import { v } from "convex/values";
import { internal } from "../_generated/api";
import { mutation } from "../_generated/server";
import { requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { checkSendability } from "./lib";

// Public messaging mutations. Sending itself is exposed by the owning modules (Inbox, campaigns,
// automations), which all go through enqueueMessage.

/** Failure reasons a person can retry once the cause is fixed (§5.6, §7.5 failed delivery panel). */
export const RETRYABLE_REASONS = ["provider_error", "insufficient_credits", "template_not_approved", "channel_disconnected", "window_closed"] as const;

/** Manual Retry for a failed outbound message `[inbox.manage]`. Re-checks sendability first; throws SEND_BLOCKED when still blocked. */
export const retry = mutation({
  args: { businessId: v.id("businesses"), messageId: v.id("messages") },
  returns: v.null(),
  handler: async (ctx, { businessId, messageId }) => {
    const { business } = await requirePermission(ctx, businessId, "inbox.manage");
    const message = await ctx.db.get(messageId);
    if (!message || message.businessId !== businessId || message.direction !== "outbound") fail("NOT_FOUND", "This message no longer exists.");
    if (message.status !== "failed" || !message.channelType || !(RETRYABLE_REASONS as readonly string[]).includes(message.failureReason ?? "")) {
      fail("CONFLICT", "Only failed messages with a fixable reason can be retried.");
    }
    const contact = await ctx.db.get(message.contactId);
    if (!contact) fail("NOT_FOUND", "This contact no longer exists.");
    const template = message.templateId ? await ctx.db.get(message.templateId) : null;
    const conversation = await ctx.db.get(message.conversationId);
    const campaign = message.campaignId ? await ctx.db.get(message.campaignId) : null;
    const result = await checkSendability(ctx, {
      business, contact, channelType: message.channelType, purpose: message.purpose ?? "service",
      hasTemplate: !!template, hasApprovedTemplate: template?.status === "approved", conversation,
      smsBody: message.body, fromReservation: (campaign?.creditsReserved ?? 0) > 0,
    });
    if (!result.ok) fail("SEND_BLOCKED", "This message still can't be sent.", { reason: result.reason });
    await ctx.db.patch(messageId, {
      status: "queued", channelId: result.channel._id, failureReason: undefined, failureDetail: undefined, failedAt: undefined, attempts: 0,
      scheduledFor: result.deferUntil,
    });
    await ctx.scheduler.runAt(result.deferUntil ?? Date.now(), internal.messaging.internal.deliver, { messageId });
    return null;
  },
});
