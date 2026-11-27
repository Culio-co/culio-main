import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { contactDisplayName } from "../core/contacts";
import { bumpEntityStat, recordEvent } from "../core/events";
import { failureReason } from "../schema/_shared";
import type { FailureReason } from "../schema/_shared";

// Spec §5.6 status callbacks: message → campaignRecipients → entity stats → events.
// Statuses only move forward (queued < sending < sent < delivered < read); failed is terminal
// (unless retried) and cannot follow delivered or read.

const MESSAGE_RANK: Partial<Record<Doc<"messages">["status"], number>> = { queued: 0, sending: 1, sent: 2, delivered: 3, read: 4 };
const RECIPIENT_RANK: Partial<Record<Doc<"campaignRecipients">["status"], number>> = { pending: 0, queued: 1, sent: 2, delivered: 3, read: 4 };

export type ProgressStatus = "sent" | "delivered" | "read";

async function bumpMessageEntities(ctx: MutationCtx, message: Doc<"messages">, counts: Record<string, number>) {
  const targets: Array<[Doc<"entityStatShards">["entityType"], string | undefined]> = [
    ["campaign", message.campaignId], ["automation", message.automationId], ["template", message.templateId],
  ];
  for (const [entityType, entityId] of targets) {
    if (entityId) await bumpEntityStat(ctx, { businessId: message.businessId, entityType, entityId, counts });
  }
}

/** Moves the campaign recipient linked to `messageId` forward (never backwards, never out of failed/skipped). */
export async function advanceRecipient(ctx: MutationCtx, messageId: Id<"messages">, status: ProgressStatus | "failed", skipReason?: FailureReason) {
  // After a channel fallback the recipient follows its fallback message; late receipts for the
  // superseded first-channel message are ignored.
  const first = await ctx.db.query("campaignRecipients").withIndex("by_message", q => q.eq("messageId", messageId)).take(5);
  const fallback = await ctx.db.query("campaignRecipients").withIndex("by_fallback_message", q => q.eq("fallbackMessageId", messageId)).take(5);
  const recipients = [...first.filter(row => row.fallbackMessageId === undefined), ...fallback];
  for (const recipient of recipients) {
    const current = RECIPIENT_RANK[recipient.status];
    if (current === undefined) continue; // failed or skipped
    if (status === "failed") {
      if (current >= 3) continue;
      await ctx.db.patch(recipient._id, { status: "failed", skipReason, updatedAt: Date.now() });
    } else if (RECIPIENT_RANK[status]! > current) {
      await ctx.db.patch(recipient._id, { status, updatedAt: Date.now() });
    }
  }
}

/** Marks an unsent or in-flight message failed: message, recipient, entity stats, `message.failed`. */
export async function markMessageFailed(ctx: MutationCtx, message: Doc<"messages">, reason: FailureReason, detail?: string, at = Date.now()) {
  const rank = MESSAGE_RANK[message.status];
  if (rank === undefined || rank >= 3) return false;
  await ctx.db.patch(message._id, { status: "failed", failureReason: reason, failureDetail: detail, failedAt: at });
  await advanceRecipient(ctx, message._id, "failed", reason);
  await bumpMessageEntities(ctx, message, { failed: 1 });
  const contact = await ctx.db.get(message.contactId);
  await recordEvent(ctx, {
    businessId: message.businessId, type: "message.failed", at,
    summary: `Message to ${contact ? contactDisplayName(contact) : "a contact"} failed (${reason}).`,
    contactId: message.contactId, conversationId: message.conversationId, messageId: message._id,
    campaignId: message.campaignId, automationId: message.automationId, channel: message.channelType, metadata: { reason },
  });
  return true;
}

/**
 * Applies a provider receipt. Returns false when it would move the status backwards or the
 * message already failed. A `read` receipt for a message never marked delivered also records
 * the delivery, so funnels stay consistent.
 */
export async function applyMessageStatus(ctx: MutationCtx, args: {
  messageId: Id<"messages">; status: "delivered" | "read" | "failed"; at?: number; failureReason?: FailureReason; detail?: string;
}): Promise<boolean> {
  const message = await ctx.db.get(args.messageId);
  if (!message || message.direction !== "outbound") return false;
  const at = args.at ?? Date.now();
  if (args.status === "failed") return markMessageFailed(ctx, message, args.failureReason ?? "provider_error", args.detail, at);

  const current = MESSAGE_RANK[message.status];
  const target = MESSAGE_RANK[args.status]!;
  if (current === undefined || current >= target) return false;
  const steps: Array<"delivered" | "read"> = args.status === "read" && current < 3 ? ["delivered", "read"] : [args.status];
  await ctx.db.patch(message._id, {
    status: args.status, deliveredAt: message.deliveredAt ?? at, ...(args.status === "read" ? { readAt: at } : {}),
  });
  await advanceRecipient(ctx, message._id, args.status);
  for (const step of steps) {
    await bumpMessageEntities(ctx, message, { [step]: 1 });
    await recordEvent(ctx, {
      businessId: message.businessId, type: step === "read" ? "message.read" : "message.delivered", at,
      summary: step === "read" ? "Message read." : "Message delivered.", contactId: message.contactId,
      conversationId: message.conversationId, messageId: message._id, campaignId: message.campaignId,
      automationId: message.automationId, channel: message.channelType,
    });
  }
  return true;
}

/** Provider receipts (webhooks in Phase 4, the demo simulator now), by message id or provider message id. */
export const applyStatus = internalMutation({
  args: {
    messageId: v.optional(v.id("messages")), providerMessageId: v.optional(v.string()),
    status: v.union(v.literal("delivered"), v.literal("read"), v.literal("failed")),
    at: v.optional(v.number()), failureReason: v.optional(failureReason), detail: v.optional(v.string()),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    let messageId = args.messageId;
    if (!messageId && args.providerMessageId) {
      messageId = (await ctx.db.query("messages").withIndex("by_provider_message", q => q.eq("providerMessageId", args.providerMessageId)).first())?._id;
    }
    if (!messageId) return false;
    return applyMessageStatus(ctx, { messageId, status: args.status, at: args.at, failureReason: args.failureReason, detail: args.detail });
  },
});
