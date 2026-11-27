import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation } from "../_generated/server";
import { notify } from "../notifications/lib";

const batchSize = 25;

export const dueSweep = internalMutation({
  args: {},
  returns: v.number(),
  handler: async ctx => {
    const now = Date.now();
    const tasks = await ctx.db.query("tasks")
      .withIndex("by_pending_due", q => q.eq("type", "follow_up").eq("status", "open")
        .eq("dueNotifiedAt", undefined).lte("dueAt", now))
      .take(batchSize);
    let sent = 0;
    for (const task of tasks) {
      const contact = task.contactId ? await ctx.db.get(task.contactId) : null;
      await ctx.db.patch(task._id, { dueNotifiedAt: now });
      if (task.contactId && (!contact || contact.businessId !== task.businessId || contact.deletedAt !== undefined || contact.isSample)) continue;
      await notify(ctx, {
        businessId: task.businessId,
        to: { userIds: [task.assigneeUserId] },
        type: "follow_up_due",
        title: "Follow-up due",
        body: task.title,
        href: task.conversationId ? `/dashboard/inbox/${task.conversationId}`
          : task.contactId ? `/dashboard/contacts/${task.contactId}` : "/dashboard",
        severity: "warning",
      });
      sent++;
    }
    if (tasks.length === batchSize) await ctx.scheduler.runAfter(0, internal.tasks.internal.dueSweep, {});
    return sent;
  },
});