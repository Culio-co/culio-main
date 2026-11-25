import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, type MutationCtx } from "../_generated/server";
import { recordEvent } from "../core/events";
import { notifyTeam } from "../core/hooks";
import { failureReason } from "../schema/_shared";
import { receiveInbound } from "./inbound";
import { META_PROVIDER, metaCloudAdapter } from "./providers/metaCloud";
import type { ProviderEvent } from "./providers/types";
import { applyMessageStatus } from "./status";

// Provider webhook processing (spec §5.6). The public routes in convex/http.ts are not registered
// yet; when they are, a route verifies size limits and calls processMetaWebhook with the raw body.

const inboundEvent = v.object({
  kind: v.literal("inbound"), eventId: v.string(), channelType: v.union(v.literal("whatsapp"), v.literal("sms")), from: v.string(),
  to: v.optional(v.string()), body: v.string(), providerMessageId: v.optional(v.string()), at: v.number(),
  media: v.optional(v.object({ providerMediaId: v.string(), mimeType: v.string(), fileName: v.optional(v.string()) })),
  accountId: v.optional(v.string()), profileName: v.optional(v.string()),
  referral: v.optional(v.object({ sourceType: v.optional(v.string()), sourceId: v.optional(v.string()), headline: v.optional(v.string()) })),
});
const statusEvent = v.object({
  kind: v.literal("status"), eventId: v.string(), providerMessageId: v.string(),
  status: v.union(v.literal("sent"), v.literal("delivered"), v.literal("read"), v.literal("failed")),
  at: v.number(), failureReason: v.optional(failureReason), detail: v.optional(v.string()),
});
const templateEvent = v.object({
  kind: v.literal("template_status"), eventId: v.string(), providerTemplateId: v.string(),
  status: v.union(v.literal("approved"), v.literal("rejected")), reason: v.optional(v.string()),
});
const channelEvent = v.object({ kind: v.literal("channel_status"), eventId: v.string(), status: v.string(), detail: v.optional(v.string()), accountId: v.optional(v.string()) });

/** Inbound events older than this are ignored; `webhookEvents` keeps ids for 30 days (A4.4). */
export const MAX_EVENT_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type ApplyResult = { inbound: number; statuses: number; templates: number; ignored: number };

async function applyTemplateStatus(ctx: MutationCtx, event: Extract<ProviderEvent, { kind: "template_status" }>) {
  const template = await ctx.db.query("templates").withIndex("by_provider_template", q => q.eq("providerTemplateId", event.providerTemplateId)).first();
  if (!template || template.status === event.status || template.status === "archived") return false;
  const now = Date.now();
  await ctx.db.patch(template._id, { status: event.status, rejectionReason: event.status === "rejected" ? event.reason ?? "Rejected by WhatsApp." : undefined, updatedAt: now });
  await recordEvent(ctx, {
    businessId: template.businessId, type: "template.status_changed", at: now, showInFeed: true,
    summary: `Template "${template.name}" was ${event.status}.`, metadata: { templateId: template._id, status: event.status },
  });
  await notifyTeam(ctx, {
    businessId: template.businessId, to: { permission: "templates.manage" }, type: event.status === "rejected" ? "template.rejected" : "template_approved",
    title: `Template "${template.name}" ${event.status}`, body: event.status === "rejected" ? event.reason : undefined,
    href: `/dashboard/templates/${template._id}`, severity: event.status === "rejected" ? "warning" : "info",
  });
  return true;
}

/** Applies parsed provider events. Inbound and status events are idempotent (dedupe by event id / forward-only statuses). */
export const applyProviderEvents = internalMutation({
  args: { provider: v.string(), events: v.array(v.union(inboundEvent, statusEvent, templateEvent, channelEvent)) },
  returns: v.object({ inbound: v.number(), statuses: v.number(), templates: v.number(), ignored: v.number() }),
  handler: async (ctx, { provider, events }) => {
    const result: ApplyResult = { inbound: 0, statuses: 0, templates: 0, ignored: 0 };
    for (const event of events) {
      if (event.kind === "inbound") {
        // Replay guard (A4.4): providers retry for at most a few days, so an older event is a replay.
        if (event.at < Date.now() - MAX_EVENT_AGE_MS) {
          result.ignored++;
          continue;
        }
        const channel = event.accountId
          ? (await ctx.db.query("channels").withIndex("by_phone_number_id", q => q.eq("phoneNumberId", event.accountId)).take(5)).find(row => row.provider === provider)
          : undefined;
        if (!channel) {
          result.ignored++;
          continue;
        }
        // Media download (provider media id → Convex storage) is part of the live setup work (A4.2).
        const body = event.body || (event.media ? `[${event.media.mimeType.split("/")[0]} received]` : "");
        const outcome = await receiveInbound(ctx, {
          channelId: channel._id, from: event.from, body, providerMessageId: event.providerMessageId, eventId: event.eventId, at: event.at,
          profileName: event.profileName, referral: event.referral ? { sourceId: event.referral.sourceId } : undefined,
        });
        if (outcome.status === "received") result.inbound++;
        else result.ignored++;
      } else if (event.kind === "status") {
        const message = await ctx.db.query("messages").withIndex("by_provider_message", q => q.eq("providerMessageId", event.providerMessageId)).first();
        if (!message || event.status === "sent") {
          result.ignored++;
          continue;
        }
        const changed = await applyMessageStatus(ctx, { messageId: message._id, status: event.status, at: event.at, failureReason: event.failureReason, detail: event.detail });
        if (changed) result.statuses++;
        else result.ignored++;
      } else if (event.kind === "template_status") {
        if (await applyTemplateStatus(ctx, event)) result.templates++;
        else result.ignored++;
      } else {
        result.ignored++; // channel health (quality, disconnects) is handled with A4.2
      }
    }
    return result;
  },
});

/** Verifies and applies a Meta webhook POST. Returns the HTTP status the route should answer with. */
export const processMetaWebhook = internalAction({
  args: { headers: v.record(v.string(), v.string()), rawBody: v.string() },
  returns: v.object({ status: v.number() }),
  handler: async (ctx, { headers, rawBody }) => {
    const parsed = await metaCloudAdapter.parseWebhook!({ headers, rawBody });
    if (!parsed.verified) return { status: 401 };
    if (parsed.events.length > 0) {
      await ctx.runMutation(internal.messaging.webhooks.applyProviderEvents, { provider: META_PROVIDER, events: parsed.events });
    }
    return { status: 200 };
  },
});
