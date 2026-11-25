import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation } from "../_generated/server";
import { contactDisplayName } from "../core/contacts";
import { can, findActiveMember } from "../core/tenancy";
import { notify } from "../notifications/lib";

const active = ["open", "waiting_on_customer", "converted"] as const;
const batchSize = 10;

export const slaSweep = internalMutation({
  args: {},
  returns: v.number(),
  handler: async ctx => {
    const now = Date.now();
    const pages = await Promise.all(active.map(status => ctx.db.query("conversations")
      .withIndex("by_pending_sla", q => q.eq("status", status).eq("needsReply", true)
        .eq("slaNotifiedAt", undefined).gte("slaDueAt", 0).lte("slaDueAt", now))
      .take(batchSize)));
    let sent = 0;
    for (const conversation of pages.flat()) {
      const { businessId, contactId, assigneeUserId } = conversation;
      const contact = await ctx.db.get(contactId);
      await ctx.db.patch(conversation._id, { slaNotifiedAt: now });
      if (!contact || contact.businessId !== businessId || contact.deletedAt !== undefined || contact.isSample) continue;
      const assignee = assigneeUserId ? await findActiveMember(ctx, businessId, assigneeUserId) : null;
      await notify(ctx, {
        businessId,
        to: assignee && can(assignee.role, "inbox.manage") ? { userIds: [assignee.userId] } : { permission: "inbox.manage" },
        type: "sla_breached",
        title: `Reply overdue for ${contactDisplayName(contact)}`,
        href: `/dashboard/inbox/${conversation._id}`,
        severity: "warning",
      });
      sent++;
    }
    if (pages.some(page => page.length === batchSize))
      await ctx.scheduler.runAfter(0, internal.inbox.internal.slaSweep, {});
    return sent;
  },
});