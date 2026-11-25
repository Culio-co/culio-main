import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { recordEvent } from "../core/events";
import { notifyTeam } from "../core/hooks";
import { failureReason } from "../schema/_shared";
import { receiveInbound } from "./inbound";
import { demoTemplateDecision, planDemoDelivery, planDemoReply } from "./providers/demo";
import { applyMessageStatus } from "./status";

// Spec §5.7 simulator. Only ever scheduled for messages and templates on demo channels.

/** After a demo send: delivery/read/failure receipts, and sometimes a customer reply (sample contacts, campaign/automation sources). */
export async function scheduleDemoLifecycle(ctx: MutationCtx, message: Doc<"messages">, contact: Doc<"contacts">) {
  if (!message.channelType) return;
  const plan = planDemoDelivery(message.channelType);
  if (plan.outcome === "failed") {
    await ctx.scheduler.runAfter(plan.afterMs, internal.messaging.demo.status, { messageId: message._id, status: "failed", failureReason: plan.reason });
    return;
  }
  await ctx.scheduler.runAfter(plan.deliveredAfterMs, internal.messaging.demo.status, { messageId: message._id, status: "delivered" });
  if (plan.readAfterMs !== undefined) {
    await ctx.scheduler.runAfter(plan.readAfterMs, internal.messaging.demo.status, { messageId: message._id, status: "read" });
  }
  if (!contact.isSample || (message.sourceType !== "campaign" && message.sourceType !== "automation")) return;
  const campaign = message.campaignId ? await ctx.db.get(message.campaignId) : null;
  const reply = planDemoReply(campaign?.goal);
  if (reply) await ctx.scheduler.runAfter(reply.afterMs, internal.messaging.demo.reply, { messageId: message._id, body: reply.body });
}

export const status = internalMutation({
  args: {
    messageId: v.id("messages"), status: v.union(v.literal("delivered"), v.literal("read"), v.literal("failed")),
    failureReason: v.optional(failureReason),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await applyMessageStatus(ctx, { messageId: args.messageId, status: args.status, failureReason: args.failureReason, detail: args.status === "failed" ? "Simulated by the demo channel." : undefined });
    return null;
  },
});

/** A simulated customer reply to a demo message, through the real inbound pipeline. */
export const reply = internalMutation({
  args: { messageId: v.id("messages"), body: v.string() },
  returns: v.null(),
  handler: async (ctx, { messageId, body }) => {
    const message = await ctx.db.get(messageId);
    if (!message?.channelId) return null;
    const contact = await ctx.db.get(message.contactId);
    if (!contact || contact.deletedAt !== undefined) return null;
    await receiveInbound(ctx, { channelId: message.channelId, from: contact.phone, body, eventId: `demo-reply-${messageId}` });
    return null;
  },
});

/** The demo channel's template review, 20 s after submission. Ignored if the template changed since. */
export const templateDecision = internalMutation({
  args: { templateId: v.id("templates"), submittedAt: v.number() },
  returns: v.null(),
  handler: async (ctx, { templateId, submittedAt }) => {
    const template = await ctx.db.get(templateId);
    if (!template || template.status !== "submitted" || template.submittedAt !== submittedAt) return null;
    const decision = demoTemplateDecision(`${template.body}\n${template.footer ?? ""}`);
    const now = Date.now();
    await ctx.db.patch(templateId, {
      status: decision.status, rejectionReason: decision.status === "rejected" ? decision.reason : undefined, updatedAt: now,
    });
    await recordEvent(ctx, {
      businessId: template.businessId, type: "template.status_changed", at: now, showInFeed: true,
      summary: decision.status === "approved" ? `Template "${template.name}" was approved.` : `Template "${template.name}" was rejected.`,
      metadata: { templateId, status: decision.status },
    });
    await notifyTeam(ctx, decision.status === "rejected"
      ? { businessId: template.businessId, to: { permission: "templates.manage" }, type: "template.rejected",
        title: `Template "${template.name}" rejected`, body: decision.reason, href: `/dashboard/templates/${templateId}`, severity: "warning" }
      : { businessId: template.businessId, to: { permission: "templates.manage" }, type: "template_approved",
        title: `Template "${template.name}" approved`, href: `/dashboard/templates/${templateId}`, severity: "info" });
    return null;
  },
});

