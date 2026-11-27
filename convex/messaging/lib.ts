import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { findBranchChannel, findDemoChannel, findSendChannel } from "../channels/lib";
import { contactDisplayName } from "../core/contacts";
import { appendMessage, getOrCreateConversation } from "../core/conversations";
import { recordEvent } from "../core/events";
import { canSendLive } from "../core/hooks";
import { availableCredits, readUsage } from "../core/usage";
import { fail } from "../lib/errors";
import { isE164 } from "../lib/phone";
import { renderMessage } from "../lib/render";
import { RATE_CURRENCY, smsCredits, whatsappCostMinor } from "../lib/rates";
import { smsSegments } from "../lib/sms";
import { DAY, HOUR, MINUTE, nextSendWindowStart } from "../lib/time";

/** Minimum gap between `lastActivityAt` writes on a channel (keeps fan-out off one hot document). */
export const CHANNEL_ACTIVITY_THROTTLE_MS = MINUTE;
import type { ChannelType, FailureReason, Purpose } from "../schema/_shared";
import { isDemoProvider } from "./providers";

// Spec §5.6 (K6): the single choke point for outbound customer messages. Nothing else may
// insert an outbound message for a customer or schedule a provider call.

export { smsSegments } from "../lib/sms";
export { extractVariables, renderMessage } from "../lib/render";

export const SERVICE_REPLY_WINDOW_MS = 7 * DAY; // "the contact wrote to the business in the last 7 days"
export const MAX_BODY_LENGTH = 4_096;

export type MessagingSettings = Pick<Doc<"businessSettings">, "messaging" | "consent">;

/**
 * Used only when a business has no businessSettings row yet. Every choice is the most
 * restrictive one (explicit consent for marketing, quiet hours on). B's `getSettings`
 * (B0.4) creates the real defaults; this is a read-only fallback, not a replacement.
 */
export const RESTRICTIVE_SETTINGS_FALLBACK: MessagingSettings = {
  messaging: {
    sendWindowStart: "08:00", sendWindowEnd: "20:00", quietHoursEnabled: true, timezoneMode: "business",
    defaultOptOutText: "Reply STOP to opt out.", language: "en", followUpSlaMinutes: 60,
    autoAssign: { mode: "none", memberUserIds: [], cursor: 0 }, requireCampaignApproval: false, pauseAutomationOnAgentReply: true,
  },
  consent: {
    optOutKeywords: ["STOP", "UNSUBSCRIBE", "NO", "CANCEL"], consentSources: [],
    marketingRequiresExplicitConsent: true, doubleOptIn: false, importRequiresConsent: true,
  },
};

/** Cross-domain read of businessSettings (§2.4); falls back to RESTRICTIVE_SETTINGS_FALLBACK. */
export async function readMessagingSettings(ctx: QueryCtx | MutationCtx, businessId: Id<"businesses">): Promise<MessagingSettings> {
  const row = await ctx.db.query("businessSettings").withIndex("by_business", q => q.eq("businessId", businessId)).first();
  return row ?? RESTRICTIVE_SETTINGS_FALLBACK;
}

function formatDate(at: number, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", year: "numeric" }).format(at);
}

/**
 * Values for every personalisation variable (§7.5 step 4): first_name, last_name, full_name,
 * business_name, city, preferred_service, last_visit_date, branch_name, staff_name and
 * custom.<key>. `extras` (e.g. appointment_date) override.
 */
export async function resolveVariables(ctx: QueryCtx | MutationCtx, args: {
  business: Doc<"businesses">; contact: Doc<"contacts">; extras?: Record<string, string>;
}): Promise<Record<string, string>> {
  const { business, contact } = args;
  const vars: Record<string, string> = {
    first_name: contact.firstName ?? "", last_name: contact.lastName ?? "",
    full_name: [contact.firstName, contact.lastName].filter(Boolean).join(" "),
    business_name: business.name, city: business.city, preferred_service: contact.preferredService ?? "",
    last_visit_date: contact.lastVisitAt ? formatDate(contact.lastVisitAt, business.timezone) : "",
    branch_name: "", staff_name: "",
  };
  const branch = contact.branchId ? await ctx.db.get(contact.branchId) : null;
  if (branch && branch.businessId === business._id) vars.branch_name = branch.name;
  if (contact.ownerUserId) {
    const members = await ctx.db.query("businessMembers")
      .withIndex("by_business_user", q => q.eq("businessId", business._id).eq("userId", contact.ownerUserId!)).take(5);
    vars.staff_name = members.find(member => member.status === "active")?.name ?? "";
  }
  for (const [key, value] of Object.entries(contact.customFields)) vars[`custom.${key}`] = value === null ? "" : String(value);
  return { ...vars, ...args.extras };
}

export type Sendability = { ok: true; channel: Doc<"channels">; deferUntil?: number } | { ok: false; reason: FailureReason };

async function isSuppressed(ctx: QueryCtx | MutationCtx, contact: Doc<"contacts">, channelType: ChannelType) {
  if (contact.optOut[channelType] !== undefined) return true;
  const rows = await ctx.db.query("suppressions").withIndex("by_business_phone", q => q.eq("businessId", contact.businessId).eq("phone", contact.phone)).take(10);
  return rows.some(row => row.channel === "all" || row.channel === channelType);
}

/**
 * The §5.6 rules in order; the first failure wins. `isTest` (a team member's own phone) and
 * `compliance` (the opt-out confirmation) skip steps 2–3; `compliance` also skips credits and
 * quiet hours. Step 4 only applies when a channel exists (a business without one gets
 * channel_disconnected rather than plan_limit). Quiet hours use the business time zone.
 */
export async function checkSendability(ctx: QueryCtx | MutationCtx, args: {
  business: Doc<"businesses">; contact: Doc<"contacts">; channelType: ChannelType; purpose: Purpose;
  hasApprovedTemplate: boolean; hasTemplate?: boolean; isTest?: boolean; compliance?: boolean;
  conversation?: Doc<"conversations"> | null; smsBody?: string; fromReservation?: boolean; now?: number;
  /** Prefetched per batch (campaign fan-out) to keep index reads per transaction low. */
  settings?: MessagingSettings; channels?: Partial<Record<ChannelType, Doc<"channels"> | null>>;
}): Promise<Sendability> {
  const { business, contact, channelType, purpose } = args;
  const now = args.now ?? Date.now();
  const skipConsent = args.isTest || args.compliance;

  // 1. Contact deleted / phone invalid.
  if (contact.deletedAt !== undefined) return { ok: false, reason: "contact_deleted" };
  if (!isE164(contact.phone)) return { ok: false, reason: "invalid_number" };

  const settings = args.settings ?? await readMessagingSettings(ctx, business._id);
  if (!skipConsent) {
    // 2. Suppression list or contact.optOut[channel].
    if (await isSuppressed(ctx, contact, channelType)) return { ok: false, reason: "opted_out" };
    // 3. Consent.
    const status = contact.consent.status;
    if (status === "do_not_message") return { ok: false, reason: "opted_out" };
    if (purpose === "marketing") {
      const allowed = status === "granted" || (status === "service_only" && !settings.consent.marketingRequiresExplicitConsent);
      if (!allowed) return { ok: false, reason: "no_consent" };
    } else {
      const wroteRecently = contact.lastInboundAt !== undefined && now - contact.lastInboundAt <= SERVICE_REPLY_WINDOW_MS;
      if (status !== "granted" && status !== "service_only" && !wroteRecently) return { ok: false, reason: "no_consent" };
    }
  }

  // The contact's branch sender first (REQ-B-8), then the workspace default (prefetched for campaigns).
  const branchChannel = !contact.isSample && contact.branchId ? await findBranchChannel(ctx, business._id, channelType, contact.branchId) : null;
  const channel = contact.isSample
    ? await findDemoChannel(ctx, business._id, channelType)
    : branchChannel ?? (args.channels && channelType in args.channels
      ? args.channels[channelType] ?? null
      : await findSendChannel(ctx, business._id, channelType));
  const demo = isDemoProvider(channel?.provider);
  // 4. Plan (live sends only).
  if (channel && !demo && !(await canSendLive(ctx, business))) return { ok: false, reason: "plan_limit" };
  // 5. Channel.
  if (!channel) return { ok: false, reason: "channel_disconnected" };
  if (channelType === "whatsapp" && contact.whatsapp === "no") return { ok: false, reason: "whatsapp_unavailable" };

  // 6. WhatsApp 24-hour window.
  if (channelType === "whatsapp") {
    const windowOpen = (args.conversation?.waWindowExpiresAt ?? 0) > now;
    if (args.hasTemplate && !args.hasApprovedTemplate) return { ok: false, reason: "template_not_approved" };
    if (!windowOpen && !args.hasApprovedTemplate) return { ok: false, reason: "window_closed" };
  }

  // 7. SMS credits (live channels only; demo messages never count against credits).
  if (channelType === "sms" && !demo && !args.compliance) {
    const needed = smsCredits(smsSegments(args.smsBody ?? "").segments, contact.phoneCountry, business.country);
    const usage = await readUsage(ctx, business._id, { period: false });
    const enough = args.fromReservation ? usage.smsCreditsReserved >= needed : availableCredits(usage) >= needed;
    if (!enough) return { ok: false, reason: "insufficient_credits" };
  }

  // 8. Quiet hours: not a failure, the message waits for the next window start.
  if (purpose === "marketing" && settings.messaging.quietHoursEnabled && !args.isTest && !args.compliance) {
    const start = nextSendWindowStart(now, { start: settings.messaging.sendWindowStart, end: settings.messaging.sendWindowEnd }, business.timezone);
    if (start > now) return { ok: true, channel, deferUntil: start };
  }
  return { ok: true, channel };
}

export type SendSource = {
  type: "agent" | "campaign" | "automation" | "api" | "system";
  userId?: string; campaignId?: Id<"campaigns">; automationId?: Id<"automations">; automationRunId?: Id<"automationRuns">;
};

export type EnqueueArgs = {
  businessId: Id<"businesses">; contactId: Id<"contacts">;
  channel: ChannelType | "auto";
  body?: string; templateId?: Id<"templates">; templateVars?: Record<string, string>;
  /** Fallbacks for variables that resolve to "" for this contact (campaign `variableDefaults`). */
  variableDefaults?: Record<string, string>;
  media?: { storageId: Id<"_storage">; mimeType: string; fileName?: string };
  purpose: Purpose;
  source: SendSource;
  scheduledFor?: number; isTest?: boolean;
  /** Opt-out confirmations only: skips consent, suppression, credits and quiet hours. */
  compliance?: boolean;
};

export type EnqueueResult =
  | { ok: true; messageId: Id<"messages">; channelType: ChannelType; deferredUntil?: number }
  | { ok: false; reason: FailureReason; messageId?: Id<"messages"> };

async function chooseChannel(ctx: MutationCtx, business: Doc<"businesses">, contact: Doc<"contacts">, conversation: Doc<"conversations"> | null): Promise<ChannelType> {
  if (conversation && conversation.lastMessagePreview !== "") return conversation.lastChannel;
  if (contact.whatsapp !== "no" && (await findSendChannel(ctx, business._id, "whatsapp"))) return "whatsapp";
  return "sms";
}

/** WhatsApp media types and size limits (A4.4, §9.4: uploads are type- and size-checked). */
export const MEDIA_LIMITS: Array<{ pattern: RegExp; maxBytes: number; label: string }> = [
  { pattern: /^image\/(jpeg|png|webp)$/, maxBytes: 5 * 1024 * 1024, label: "Images (JPEG, PNG or WebP) up to 5 MB" },
  { pattern: /^video\/(mp4|3gpp)$/, maxBytes: 16 * 1024 * 1024, label: "Videos (MP4) up to 16 MB" },
  { pattern: /^audio\/(aac|mp4|mpeg|amr|ogg)$/, maxBytes: 16 * 1024 * 1024, label: "Audio up to 16 MB" },
  { pattern: /^(application\/pdf|application\/vnd\.openxmlformats-officedocument\.[a-z.]+|application\/msword|application\/vnd\.ms-(excel|powerpoint)|text\/plain)$/, maxBytes: 100 * 1024 * 1024, label: "Documents (PDF, Office or text) up to 100 MB" },
];

/** Checks the stored file itself (not the caller's claimed type): it must exist and fit WhatsApp's limits. */
async function requireSendableMedia(ctx: MutationCtx, media: NonNullable<EnqueueArgs["media"]>) {
  const file = await ctx.db.system.get(media.storageId);
  if (!file) fail("NOT_FOUND", "This attachment no longer exists. Upload it again.", { field: "media" });
  const type = (file.contentType ?? media.mimeType).toLowerCase().split(";")[0].trim();
  const rule = MEDIA_LIMITS.find(item => item.pattern.test(type));
  if (!rule) fail("VALIDATION", "This file type can't be sent on WhatsApp. Send an image, video, audio file or document.", { field: "media" });
  if (file.size > rule.maxBytes) fail("VALIDATION", `This file is too large. ${rule.label}.`, { field: "media" });
}

/**
 * Validates, renders and checks the message, stores it through appendMessage (`queued`) and
 * schedules delivery at `scheduledFor ?? now` (or the next send window). Blocked sends from
 * campaigns and automations are stored as failed messages (without touching the conversation)
 * so their reports can show the reason; other sources just get `{ ok: false, reason }`.
 */
export async function enqueueMessage(ctx: MutationCtx, args: EnqueueArgs): Promise<EnqueueResult> {
  const business = await ctx.db.get(args.businessId);
  if (!business) fail("NOT_FOUND", "This workspace no longer exists.");
  const contact = await ctx.db.get(args.contactId);
  if (!contact || contact.businessId !== args.businessId) fail("NOT_FOUND", "This contact no longer exists.");

  const template = args.templateId ? await ctx.db.get(args.templateId) : null;
  if (args.templateId && (!template || template.businessId !== args.businessId || template.status === "archived")) {
    fail("NOT_FOUND", "This template no longer exists.");
  }
  const existing = await ctx.db.query("conversations")
    .withIndex("by_business_contact", q => q.eq("businessId", args.businessId).eq("contactId", args.contactId)).first();
  const channelType = args.channel === "auto" ? await chooseChannel(ctx, business, contact, existing) : args.channel;
  if (template && template.channel !== "both" && template.channel !== channelType) {
    fail("VALIDATION", `This template is for ${template.channel === "sms" ? "SMS" : "WhatsApp"} only.`, { field: "templateId" });
  }

  const source = args.body ?? (template ? (channelType === "sms" ? template.smsBody ?? template.body : template.body) : "");
  if (!source.trim() && !args.media) fail("VALIDATION", "Write a message before sending.", { field: "body" });
  if (args.media && channelType === "sms") fail("VALIDATION", "Attachments can only be sent on WhatsApp.", { field: "media" });
  if (args.media) await requireSendableMedia(ctx, args.media);
  const resolved = await resolveVariables(ctx, { business, contact });
  for (const [name, fallback] of Object.entries(args.variableDefaults ?? {})) if (!resolved[name]) resolved[name] = fallback;
  const vars = { ...resolved, ...args.templateVars };
  const body = renderMessage(source, vars);
  if (body.length > MAX_BODY_LENGTH) fail("VALIDATION", "This message is too long.", { field: "body" });

  const campaign = args.source.campaignId ? await ctx.db.get(args.source.campaignId) : null;
  const fromReservation = (campaign?.creditsReserved ?? 0) > 0;
  const hasApprovedTemplate = template?.status === "approved";
  const sendability = await checkSendability(ctx, {
    business, contact, channelType, purpose: args.purpose, hasTemplate: !!template, hasApprovedTemplate,
    isTest: args.isTest, compliance: args.compliance, conversation: existing, smsBody: body, fromReservation,
  });
  const now = Date.now();
  const segments = channelType === "sms" ? smsSegments(body).segments : undefined;
  const templateVars = template ? Object.fromEntries(template.variables.map(name => [name, vars[name] ?? ""])) : undefined;
  const kind = template ? "template" as const : args.media ? "media" as const : "text" as const;

  if (!sendability.ok) {
    if (args.source.type !== "campaign" && args.source.type !== "automation") return { ok: false, reason: sendability.reason };
    const conversationId = existing?._id ?? await getOrCreateConversation(ctx, { businessId: args.businessId, contactId: args.contactId, channelType });
    // Recorded for reports only; a blocked send is not part of the conversation's flow.
    const messageId = await ctx.db.insert("messages", {
      businessId: args.businessId, conversationId, contactId: args.contactId, channelType, direction: "outbound", kind, body,
      media: args.media, templateId: args.templateId, templateVars, purpose: args.purpose, status: "failed",
      failureReason: sendability.reason, attempts: 0, sourceType: args.source.type, sentByUserId: args.source.userId,
      campaignId: args.source.campaignId, automationId: args.source.automationId, automationRunId: args.source.automationRunId,
      smsSegments: segments, failedAt: now, createdAt: now,
    });
    await recordEvent(ctx, {
      businessId: args.businessId, type: "message.failed", at: now, summary: `Message to ${contactDisplayName(contact)} was not sent (${sendability.reason}).`,
      contactId: args.contactId, conversationId, messageId, campaignId: args.source.campaignId, automationId: args.source.automationId,
      channel: channelType, metadata: { reason: sendability.reason },
    });
    return { ok: false, reason: sendability.reason, messageId };
  }

  const conversationId = existing?._id ?? await getOrCreateConversation(ctx, { businessId: args.businessId, contactId: args.contactId, channelType });
  const deliverAt = Math.max(now, sendability.deferUntil ?? 0, args.scheduledFor ?? 0);
  const messageId = await appendMessage(ctx, {
    businessId: args.businessId, conversationId, contactId: args.contactId, channelId: sendability.channel._id, channelType,
    direction: "outbound", kind, body, media: args.media, templateId: args.templateId, templateVars, purpose: args.purpose,
    status: "queued", sourceType: args.source.type, sentByUserId: args.source.userId, campaignId: args.source.campaignId,
    automationId: args.source.automationId, automationRunId: args.source.automationRunId, smsSegments: segments,
    scheduledFor: deliverAt > now ? deliverAt : undefined,
  });
  // Throttled so a campaign fan-out doesn't write the same template document for every message (K9).
  if (template && now - (template.lastUsedAt ?? 0) > HOUR) await ctx.db.patch(template._id, { lastUsedAt: now });
  await ctx.scheduler.runAt(deliverAt, internal.messaging.internal.deliver, { messageId });
  return { ok: true, messageId, channelType, deferredUntil: sendability.deferUntil };
}

/** Estimated WhatsApp cost (USD minor units, marketing rate for the business country) and SMS credits. */
export async function estimateCost(ctx: QueryCtx | MutationCtx, args: {
  businessId: Id<"businesses">; whatsappCount: number; smsBodies: string[] | { count: number; body: string };
}): Promise<{ whatsappCostMinor: number; smsCredits: number; currency: string }> {
  const business = await ctx.db.get(args.businessId);
  if (!business) fail("NOT_FOUND", "This workspace no longer exists.");
  const bodies = Array.isArray(args.smsBodies) ? args.smsBodies.map(body => ({ count: 1, body })) : [args.smsBodies];
  const credits = bodies.reduce((sum, { count, body }) => sum + count * smsCredits(smsSegments(body).segments), 0);
  return { whatsappCostMinor: whatsappCostMinor(business.country, "marketing", args.whatsappCount), smsCredits: credits, currency: RATE_CURRENCY };
}
