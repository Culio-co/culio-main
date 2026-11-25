import { v } from "convex/values";
import { mutation, type MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { findActiveMember, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { lit } from "../schema/_shared";
import { createTask } from "./lib";

const businessId = v.id("businesses");
const taskId = v.id("tasks");

export const create = mutation({
  args: {
    businessId,
    type: lit("follow_up", "task"),
    title: v.string(),
    dueAt: v.number(),
    assigneeUserId: v.string(),
    contactId: v.optional(v.id("contacts")),
    conversationId: v.optional(v.id("conversations")),
    note: v.optional(v.string()),
  },
  returns: taskId,
  handler: async (ctx, { note, ...args }) => {
    const { user } = await requirePermission(
      ctx,
      args.businessId,
      "contacts.edit",
    );
    if (args.title.trim().length > 160 || (note?.trim().length ?? 0) > 5000)
      fail(
        "VALIDATION",
        "Use up to 160 characters for the title and 5,000 for the note.",
      );
    const id = await createTask(ctx, { ...args, createdBy: user._id });
    if (note?.trim()) await ctx.db.patch(id, { note: note.trim() });
    return id;
  },
});

async function editableTask(
  ctx: MutationCtx,
  businessId: Id<"businesses">,
  taskId: Id<"tasks">,
) {
  await requirePermission(ctx, businessId, "contacts.edit");
  const task = await ctx.db.get(taskId);
  if (!task || task.businessId !== businessId)
    fail("NOT_FOUND", "This task is unavailable.");
  return task;
}

export const complete = mutation({
  args: { businessId, taskId },
  returns: v.null(),
  handler: async (ctx, args) => {
    const task = await editableTask(ctx, args.businessId, args.taskId);
    if (task.status === "open")
      await ctx.db.patch(task._id, { status: "done", completedAt: Date.now() });
    return null;
  },
});

export const reassign = mutation({
  args: { businessId, taskId, assigneeUserId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const task = await editableTask(ctx, args.businessId, args.taskId);
    if (task.status === "done")
      fail("CONFLICT", "This task is already complete.");
    if (!(await findActiveMember(ctx, args.businessId, args.assigneeUserId)))
      fail("NOT_FOUND", "This member is unavailable.");
    await ctx.db.patch(task._id, { assigneeUserId: args.assigneeUserId });
    return null;
  },
});
