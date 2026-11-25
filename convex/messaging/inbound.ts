import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { contactDisplayName, optOutContact, patchContact, setTags, upsertContactByPhone } from "../core/contacts";
import { appendMessage, getOrCreateConversation } from "../core/conversations";
import { bumpEntityStat, recordEvent } from "../core/events";
import { assignConversationTo, autoAssignConversation, notifyTeam } from "../core/hooks";
import type { Actor } from "../core/tenancy";
import { findRefToken } from "../lib/ids";
import { consumeAlertCommand } from "../notifications/whatsappLink";
import { normalizePhone } from "../lib/phone";
import type { LeadSource } from "../schema/_shared";
import { CHANNEL_ACTIVITY_THROTTLE_MS, enqueueMessage, readMessagingSettings } from "./lib";
import { routeReply } from "../automations/lib";

// Spec §5.6 inbound pipeline: dedupe → channel → contact → conversation → message →
// WhatsApp reachability → opt-out keywords → capture-link effects → reply attribution →
// automation resume / triggers (A3.1) → auto-assign (B hook) → events → notifications (B hook).

export const ATTRIBUTION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
export const OPT_OUT_CONFIRMATION = "You're unsubscribed from {{business_name}} messages. You won't receive more marketing messages from us.";

const CAPTURE_SOURCE: Record<Doc<"captureLinks">["kind"], LeadSource> = {
  qr: "qr", whatsapp_link: "whatsapp_link", website_widget: "website", instagram: "instagram", google_business: "google_business", ad: "ads",
};

export type InboundInput = {
  channelId: Id<"channels">; from: string; body: string; providerMessageId?: string; eventId?: string; at?: number;
  media?: { storageId: Id<"_storage">; mimeType: string; fileName?: string };
  /** WhatsApp profile name: used as the first name of a new contact. */
  profileName?: string;
  /** Click-to-WhatsApp ad referral: the lead is sourced "ads" (sourceDetail = ad id). */
  referral?: { sourceId?: string };
};
export type InboundResult =
  | { status: "received"; messageId: Id<"messages">; conversationId: Id<"conversations">; contactId: Id<"contacts">; optedOut: boolean }
  | { status: "duplicate" }
  | { status: "ignored"; reason: string };

/** Removes the "(ref REF-XXXXX)" marker a capture link appends to the opening message. */
export function stripRefToken(body: string, token: string): string {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return body.replace(new RegExp(`\\s*\\(?ref\\s+${escaped}\\)?`, "i"), "").replace(new RegExp(escaped, "i"), "").trim();
}

/** Exact keyword match after trim and upper-case (spec §5.6). */
export function isOptOutKeyword(body: string, keywords: string[]): boolean {
  const text = body.trim().toUpperCase();
  return text.length > 0 && keywords.some(keyword => keyword.trim().toUpperCase() === text);
}

export async function receiveInbound(ctx: MutationCtx, input: InboundInput): Promise<InboundResult> {
  const channel = await ctx.db.get(input.channelId);
  if (!channel) return { status: "ignored", reason: "unknown_channel" };
  // 1. Idempotency.
  if (input.eventId) {
    const seen = await ctx.db.query("webhookEvents").withIndex("by_event", q => q.eq("provider", channel.provider).eq("eventId", input.eventId!)).first();
    if (seen) return { status: "duplicate" };
    await ctx.db.insert("webhookEvents", { provider: channel.provider, eventId: input.eventId, receivedAt: Date.now() });
  }
  if (input.providerMessageId) {
    const seen = await ctx.db.query("messages").withIndex("by_provider_message", q => q.eq("providerMessageId", input.providerMessageId)).first();
    if (seen) return { status: "duplicate" };
  }
  const business = await ctx.db.get(channel.businessId);
  if (!business) return { status: "ignored", reason: "unknown_business" };
  if (business.deletionRequestedAt !== undefined) return { status: "ignored", reason: "workspace_read_only" };
  const normalized = normalizePhone(input.from, business.country);
  if (!normalized) return { status: "ignored", reason: "invalid_number" };
  const at = input.at ?? Date.now();
  if (await consumeAlertCommand(ctx, channel, normalized.phone, input.body, at))
    return { status: "ignored", reason: "notification_command" };
  const customer: Actor = { type: "customer" };

  // 2. Capture link marker.
  const token = findRefToken(input.body);
  const link = token
    ? await ctx.db.query("captureLinks").withIndex("by_business_ref", q => q.eq("businessId", business._id).eq("refToken", token)).first()
    : null;
  const captureLink = link && link.archivedAt === undefined ? link : null;
  const body = token ? stripRefToken(input.body, token) : input.body.trim();

  // 3. Contact and conversation.
  const profileName = input.profileName?.trim().slice(0, 80) || undefined;
  const { contactId, created } = await upsertContactByPhone(ctx, {
    businessId: business._id, phone: input.from,
    source: captureLink ? CAPTURE_SOURCE[captureLink.kind] : input.referral ? "ads" : "inbound",
    sourceDetail: captureLink?._id ?? input.referral?.sourceId, sourceChannel: channel.type, actor: customer,
    defaults: { lifecycleStage: "new_lead", branchId: captureLink?.branchId ?? channel.branchId, firstName: profileName },
  });
  const conversationId = await getOrCreateConversation(ctx, { businessId: business._id, contactId, channelType: channel.type });
  const recent = await ctx.db.query("messages").withIndex("by_conversation", q => q.eq("conversationId", conversationId).gte("createdAt", at - ATTRIBUTION_WINDOW_MS)).order("desc").take(100);
  const lastOutbound = recent.find(message => message.direction === "outbound" && message.status !== "failed") ?? null;
  const isEnquiry = !recent.some(message => message.direction !== "internal" && message.status !== "failed");
  const firstInbound = (await ctx.db.get(conversationId))?.firstInboundAt === undefined;

  // 4. Message (kernel updates unread, window, needsReply, SLA, status transitions).
  const messageId = await appendMessage(ctx, {
    businessId: business._id, conversationId, contactId, channelId: channel._id, channelType: channel.type,
    direction: "inbound", kind: input.media ? "media" : "text", body, media: input.media, status: "received",
    sourceType: "customer", providerMessageId: input.providerMessageId, createdAt: at,
  });
  if (at - (channel.lastActivityAt ?? 0) > CHANNEL_ACTIVITY_THROTTLE_MS) await ctx.db.patch(channel._id, { lastActivityAt: at });
  const contact = (await ctx.db.get(contactId))!;
  if (channel.type === "whatsapp" && contact.whatsapp !== "yes") await patchContact(ctx, contactId, { whatsapp: "yes" }, customer);
  if (channel.type === "sms" && contact.sms !== "yes") await patchContact(ctx, contactId, { sms: "yes" }, customer);

  // 5. Opt-out keywords: honoured in this transaction, confirmed once, nothing else runs.
  const settings = await readMessagingSettings(ctx, business._id);
  if (isOptOutKeyword(body, settings.consent.optOutKeywords)) {
    await optOutContact(ctx, { contactId, channel: channel.type, reason: "keyword", sourceMessageId: messageId, campaignId: lastOutbound?.campaignId, actor: customer });
    if (lastOutbound?.campaignId) await markRecipient(ctx, lastOutbound.campaignId, contactId, { optedOutAt: at }, "opt_outs");
    await enqueueMessage(ctx, {
      businessId: business._id, contactId, channel: channel.type, body: OPT_OUT_CONFIRMATION, purpose: "service",
      source: { type: "system" }, compliance: true,
    });
    return { status: "received", messageId, conversationId, contactId, optedOut: true };
  }

  // 6. Capture-link effects (first message carrying the marker).
  if (captureLink) {
    if (captureLink.tagIds.length > 0) await setTags(ctx, { businessId: business._id, contactIds: [contactId], add: captureLink.tagIds, actor: customer });
    const conversation = (await ctx.db.get(conversationId))!;
    if (conversation.sourceCaptureLinkId === undefined) await ctx.db.patch(conversationId, { sourceCaptureLinkId: captureLink._id });
    if (captureLink.assigneeUserId && conversation.assigneeUserId === null) {
      await assignConversationTo(ctx, { conversationId, userId: captureLink.assigneeUserId, actor: customer });
    }
    if (!contact.branchId && captureLink.branchId) await patchContact(ctx, contactId, { branchId: captureLink.branchId }, customer);
    await bumpEntityStat(ctx, { businessId: business._id, entityType: "captureLink", entityId: captureLink._id, counts: { messages: 1, ...(created ? { leads: 1 } : {}) } });
  }

  // 7. Reply attribution to the most recent campaign/automation outbound in the window.
  const attributed = lastOutbound && (lastOutbound.campaignId || lastOutbound.automationId) ? lastOutbound : null;
  let segmentId: string | undefined;
  if (attributed?.campaignId) {
    const campaign = await ctx.db.get(attributed.campaignId);
    segmentId = campaign?.audience.segmentId;
    await markRecipient(ctx, attributed.campaignId, contactId, { repliedAt: at }, "replies");
  }
  if (attributed?.automationId) await bumpEntityStat(ctx, { businessId: business._id, entityType: "automation", entityId: attributed.automationId, counts: { replies: 1 } });
  if (attributed?.templateId) await bumpEntityStat(ctx, { businessId: business._id, entityType: "template", entityId: attributed.templateId, counts: { replies: 1 } });

  // 8. Automations: a run waiting for this contact's reply continues; otherwise triggers match on the event below.
  const resumedRun = await routeReply(ctx, { contactId, body });

  // 9. Auto-assign when unassigned (B hook).
  if ((await ctx.db.get(conversationId))!.assigneeUserId === null) await autoAssignConversation(ctx, { conversationId, actor: { type: "system" } });

  // 10. Events.
  const name = contactDisplayName(contact);
  const campaignName = attributed?.campaignId ? (await ctx.db.get(attributed.campaignId))?.name : undefined;
  await recordEvent(ctx, {
    businessId: business._id, type: "message.inbound", at, showInFeed: !!campaignName,
    summary: campaignName ? `${name} replied to ${campaignName}.` : `${name} sent a message.`,
    contactId, conversationId, messageId, campaignId: attributed?.campaignId, automationId: attributed?.automationId,
    captureLinkId: captureLink?._id, channel: channel.type, source: contact.source,
    metadata: { isReply: !!lastOutbound, segmentId, attributedSendAt: lastOutbound?.sentAt ?? lastOutbound?.createdAt, firstInbound, resumedRun },
  });
  if (isEnquiry) {
    await recordEvent(ctx, {
      businessId: business._id, type: "enquiry.created", at, showInFeed: true,
      summary: captureLink ? `New lead from ${captureLink.name}: "${body.slice(0, 80)}"` : `New enquiry from ${name}.`,
      contactId, conversationId, messageId, captureLinkId: captureLink?._id, channel: channel.type, source: contact.source,
    });
  }

  // 11. Notifications (B hook).
  if (isEnquiry) {
    await notifyTeam(ctx, {
      businessId: business._id, to: { permission: "inbox.manage" }, type: "enquiry.new", title: `New enquiry from ${name}`,
      body: body.slice(0, 140), href: `/dashboard/inbox/${conversationId}`, severity: "info",
    });
  }
  return { status: "received", messageId, conversationId, contactId, optedOut: false };
}

async function markRecipient(
  ctx: MutationCtx, campaignId: Id<"campaigns">, contactId: Id<"contacts">,
  patch: { repliedAt?: number; optedOutAt?: number }, stat: "replies" | "opt_outs",
) {
  const recipient = await ctx.db.query("campaignRecipients").withIndex("by_campaign_contact", q => q.eq("campaignId", campaignId).eq("contactId", contactId)).first();
  const field = patch.repliedAt !== undefined ? "repliedAt" : "optedOutAt";
  if (recipient && recipient[field] === undefined) await ctx.db.patch(recipient._id, { ...patch, updatedAt: Date.now() });
  if (!recipient || recipient[field] === undefined) {
    const campaign = await ctx.db.get(campaignId);
    if (campaign) await bumpEntityStat(ctx, { businessId: campaign.businessId, entityType: "campaign", entityId: campaignId, counts: { [stat]: 1 } });
  }
}

/** Provider webhooks (Phase 4) call this after verifying the signature. */
export const receive = internalMutation({
  args: {
    channelId: v.id("channels"), from: v.string(), body: v.string(), providerMessageId: v.optional(v.string()),
    eventId: v.optional(v.string()), at: v.optional(v.number()),
    media: v.optional(v.object({ storageId: v.id("_storage"), mimeType: v.string(), fileName: v.optional(v.string()) })),
    profileName: v.optional(v.string()), referral: v.optional(v.object({ sourceId: v.optional(v.string()) })),
  },
  handler: async (ctx, args) => receiveInbound(ctx, args),
});
