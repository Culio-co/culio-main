import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type MutationCtx } from "../_generated/server";
import { contactDisplayName } from "../core/contacts";
import { bumpEntityStat, bumpStat, recordEvent } from "../core/events";
import { statsDimension } from "../lib/statsScope";
import { addPeriodUsage, debitSmsCredits } from "../core/usage";
import { decryptSecret, messagingKey } from "../lib/crypto";
import { RATE_CURRENCY, smsCredits, whatsappCostMinor } from "../lib/rates";
import { failureReason } from "../schema/_shared";
import { scheduleDemoLifecycle } from "./demo";
import { CHANNEL_ACTIVITY_THROTTLE_MS } from "./lib";
import { getAdapter, isDemoProvider } from "./providers";
import type { SendInput, SendResult } from "./providers/types";
import { advanceRecipient, markMessageFailed } from "./status";

// Spec §5.6 delivery pipeline: deliver (action) → claim (compare-and-set queued → sending) →
// adapter.send → report (sent + providerMessageId, credits, events; or retry / failed).

export const MAX_ATTEMPTS = 3;
const BASE_BACKOFF_MS = 2_000;

export function retryDelayMs(attempts: number) {
  return BASE_BACKOFF_MS * 2 ** Math.max(0, attempts - 1);
}

const sendPayload = v.object({
  messageId: v.id("messages"), provider: v.string(), channelId: v.id("channels"), to: v.string(), body: v.string(),
  template: v.optional(v.object({ name: v.string(), language: v.string(), variables: v.array(v.string()) })),
  media: v.optional(v.object({ storageId: v.id("_storage"), mimeType: v.string(), fileName: v.optional(v.string()) })),
});

/** Compare-and-set `queued → sending`. Returns null (and sends nothing) unless this call won the message. */
export const claim = internalMutation({
  args: { messageId: v.id("messages") },
  returns: v.union(v.null(), sendPayload),
  handler: async (ctx, { messageId }) => {
    const message = await ctx.db.get(messageId);
    if (!message || message.status !== "queued" || message.direction !== "outbound") return null;
    const fail = async (reason: Doc<"messages">["failureReason"] & string, detail?: string) => {
      await markMessageFailed(ctx, message, reason, detail);
      return null;
    };
    const business = await ctx.db.get(message.businessId);
    if (business?.deletionRequestedAt !== undefined) return fail("cancelled", "The workspace is read-only.");
    if (message.campaignId) {
      const campaign = await ctx.db.get(message.campaignId);
      if (!campaign || campaign.status === "cancelled") return fail("cancelled", "The campaign was cancelled before this message was sent.");
    }
    const contact = await ctx.db.get(message.contactId);
    if (!contact || contact.deletedAt !== undefined) return fail("contact_deleted");
    const channel = message.channelId ? await ctx.db.get(message.channelId) : null;
    if (!channel || channel.status !== "connected") return fail("channel_disconnected", "The channel was disconnected before this message was sent.");
    if (contact.isSample && !isDemoProvider(channel.provider)) return fail("channel_disconnected", "Sample contacts use demo channels.");
    if (message.purpose === "marketing" && message.sourceType !== "system") {
      const optedOut = contact.optOut[channel.type] !== undefined || contact.consent.status === "do_not_message";
      if (optedOut) return fail("opted_out", "The contact opted out before this message was sent.");
    }
    await ctx.db.patch(messageId, { status: "sending", attempts: message.attempts + 1 });
    const template = message.templateId ? await ctx.db.get(message.templateId) : null;
    return {
      messageId, provider: channel.provider, channelId: channel._id, to: contact.phone, body: message.body,
      template: template ? {
        name: template.providerTemplateName ?? template.name, language: template.language,
        variables: template.variables.map(name => message.templateVars?.[name] ?? ""),
      } : undefined,
      media: message.media,
    };
  },
});

const sendResult = v.union(
  v.object({ ok: v.literal(true), providerMessageId: v.string() }),
  v.object({ ok: v.literal(false), retryable: v.boolean(), reason: failureReason, detail: v.string() }),
);

async function chargeSms(ctx: MutationCtx, message: Doc<"messages">, business: Doc<"businesses">, contact: Doc<"contacts"> | null) {
  const credits = smsCredits(message.smsSegments ?? 1, contact?.phoneCountry, business.country);
  if (credits <= 0) return;
  const campaign = message.campaignId ? await ctx.db.get(message.campaignId) : null;
  const branchId = contact?.branchId;
  const dims = ["channel:sms"];
  if (branchId) dims.push(statsDimension("all", { branchId }), statsDimension("channel:sms", { branchId }));
  if (campaign) {
    const key = "campaign:" + campaign._id;
    dims.push(key, statsDimension(key, { channel: "sms" }));
    if (branchId) dims.push(statsDimension(key, { branchId }), statsDimension(key, { branchId, channel: "sms" }));
  }
  await bumpStat(ctx, { businessId: business._id, metric: "sms_credits_used", dims, sum: credits });
  // A running campaign pays from its reservation: count it on the sharded campaign stats and
  // settle once when the campaign ends (never write businessUsage per message, K9).
  if (campaign?.status === "running" && campaign.creditsReserved > 0) {
    await bumpEntityStat(ctx, { businessId: business._id, entityType: "campaign", entityId: campaign._id, counts: { credits_used: credits } });
    return;
  }
  await debitSmsCredits(ctx, { businessId: business._id, amount: credits, messageId: message._id, campaignId: message.campaignId, allowOverdraft: true });
}

/** Records the adapter result: sent (+ credits, usage, cost, events, demo lifecycle), a retry, or failure. */
export const report = internalMutation({
  args: { messageId: v.id("messages"), result: sendResult },
  returns: v.null(),
  handler: async (ctx, { messageId, result }) => {
    const message = await ctx.db.get(messageId);
    if (!message || message.status !== "sending") return null;
    if (!result.ok) {
      if (result.retryable && message.attempts < MAX_ATTEMPTS) {
        await ctx.db.patch(messageId, { status: "queued", failureDetail: result.detail });
        await ctx.scheduler.runAfter(retryDelayMs(message.attempts), internal.messaging.internal.deliver, { messageId });
      } else {
        await markMessageFailed(ctx, message, result.reason, result.detail);
      }
      return null;
    }
    const business = (await ctx.db.get(message.businessId))!;
    const channel = message.channelId ? await ctx.db.get(message.channelId) : null;
    const contact = await ctx.db.get(message.contactId);
    const demo = isDemoProvider(channel?.provider);
    const now = Date.now();
    let costMinor: number | undefined;
    if (!demo && message.channelType === "whatsapp") {
      const template = message.templateId ? await ctx.db.get(message.templateId) : null;
      const category = template ? template.waCategory ?? (message.purpose === "marketing" ? "marketing" : "utility") : "service";
      costMinor = whatsappCostMinor(contact?.phoneCountry, category, 1);
    }
    await ctx.db.patch(messageId, {
      status: "sent", providerMessageId: result.providerMessageId, sentAt: now, failureDetail: undefined,
      costMinor, costCurrency: costMinor === undefined ? undefined : RATE_CURRENCY,
    });
    if (!demo) {
      if (message.channelType === "sms") await chargeSms(ctx, message, business, contact);
      await addPeriodUsage(ctx, business._id, message.channelType === "sms" ? { smsSegments: message.smsSegments ?? 1 } : { whatsappMessages: 1 });
    }
    if (channel && now - (channel.lastActivityAt ?? 0) > CHANNEL_ACTIVITY_THROTTLE_MS) await ctx.db.patch(channel._id, { lastActivityAt: now });
    await advanceRecipient(ctx, messageId, "sent");
    for (const [entityType, entityId] of [["campaign", message.campaignId], ["automation", message.automationId], ["template", message.templateId]] as const) {
      if (entityId) await bumpEntityStat(ctx, { businessId: business._id, entityType, entityId, counts: { sent: 1 } });
    }
    await recordEvent(ctx, {
      businessId: business._id, type: "message.sent", at: now,
      summary: `Message sent to ${contact ? contactDisplayName(contact) : "a contact"}.`,
      contactId: message.contactId, conversationId: message.conversationId, messageId, campaignId: message.campaignId,
      automationId: message.automationId, actorUserId: message.sentByUserId, channel: message.channelType, value: costMinor,
    });
    if (demo && contact) await scheduleDemoLifecycle(ctx, { ...message, status: "sent" }, contact);
    return null;
  },
});

/** Delivers one queued message. Safe to run concurrently: only the call that wins `claim` reaches the adapter. */
export const deliver = internalAction({
  args: { messageId: v.id("messages") },
  returns: v.null(),
  handler: async (ctx, { messageId }) => {
    const payload = await ctx.runMutation(internal.messaging.internal.claim, { messageId });
    if (!payload) return null;
    const adapter = getAdapter(payload.provider);
    let result: SendResult;
    if (!adapter) {
      result = { ok: false, retryable: false, reason: "provider_error", detail: `No adapter for provider "${payload.provider}".` };
    } else {
      const { channel, secret } = await ctx.runQuery(internal.messaging.internal.channelForSend, { channelId: payload.channelId });
      const mediaUrl = payload.media ? await ctx.storage.getUrl(payload.media.storageId) : null;
      let secrets: unknown = null;
      if (secret) {
        try {
          secrets = JSON.parse(await decryptSecret(secret, messagingKey()));
        } catch {
          secrets = null; // the adapter reports missing credentials as channel_disconnected
        }
      }
      const input: SendInput = {
        channel: channel!, secrets, to: payload.to, body: payload.body, template: payload.template,
        media: payload.media && mediaUrl ? { url: mediaUrl, mimeType: payload.media.mimeType, fileName: payload.media.fileName } : undefined,
      };
      try {
        result = await adapter.send(input);
      } catch (error) {
        // Ambiguous (timeout, 5xx, crash): never retried automatically; the user can Retry.
        result = { ok: false, retryable: false, reason: "provider_error", detail: error instanceof Error ? error.message.slice(0, 500) : "Unknown provider error." };
      }
    }
    await ctx.runMutation(internal.messaging.internal.report, { messageId, result });
    return null;
  },
});

/** Channel row and its encrypted credentials for the adapter (decrypted in the action, never returned to clients). */
export const channelForSend = internalQuery({
  args: { channelId: v.id("channels") },
  handler: async (ctx, { channelId }): Promise<{ channel: Doc<"channels"> | null; secret: { ciphertext: string; iv: string } | null }> => {
    const channel = await ctx.db.get(channelId);
    if (!channel || isDemoProvider(channel.provider)) return { channel, secret: null };
    const row = await ctx.db.query("channelSecrets").withIndex("by_channel", q => q.eq("channelId", channelId)).first();
    return { channel, secret: row ? { ciphertext: row.ciphertext, iv: row.iv } : null };
  },
});
