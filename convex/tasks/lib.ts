import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { recordEvent } from "../core/events";
import { findActiveMember, type Actor } from "../core/tenancy";
import { fail } from "../lib/errors";

export type TaskInput = Pick<
  Doc<"tasks">,
  | "businessId"
  | "type"
  | "title"
  | "dueAt"
  | "assigneeUserId"
  | "contactId"
  | "conversationId"
  | "createdBy"
  | "note"
>;

async function refreshFollowUp(
  ctx: MutationCtx,
  conversationId: Id<"conversations">,
) {
  const conversation = await ctx.db.get(conversationId);
  if (!conversation) return;
  const next = await ctx.db
    .query("tasks")
    .withIndex("by_conversation_type_status_due", (q) =>
      q
        .eq("conversationId", conversationId)
        .eq("type", "follow_up")
        .eq("status", "open"),
    )
    .first();
  if (conversation.followUpAt !== next?.dueAt)
    await ctx.db.patch(conversationId, { followUpAt: next?.dueAt });
}

export async function createTask(
  ctx: MutationCtx,
  args: TaskInput,
): Promise<Id<"tasks">> {
  const { businessId, assigneeUserId, contactId, conversationId } = args;
  if (!(await findActiveMember(ctx, businessId, assigneeUserId)))
    fail("NOT_FOUND", "This member is unavailable.");
  const conversation = conversationId ? await ctx.db.get(conversationId) : null;
  if (
    conversationId &&
    (!conversation ||
      conversation.businessId !== businessId ||
      (contactId && contactId !== conversation.contactId))
  )
    fail("NOT_FOUND", "This conversation is unavailable.");
  const linkedContactId = contactId ?? conversation?.contactId;
  const contact = linkedContactId ? await ctx.db.get(linkedContactId) : null;
  if (
    linkedContactId &&
    (!contact ||
      contact.businessId !== businessId ||
      contact.deletedAt !== undefined)
  )
    fail("NOT_FOUND", "This contact is unavailable.");

  const title = args.title.trim();
  const note = args.note?.trim() || undefined;
  if (
    !title ||
    title.length > 200 ||
    !Number.isFinite(args.dueAt) ||
    (note?.length ?? 0) > 5000
  )
    fail(
      "VALIDATION",
      "Enter a title, valid due date and a note of up to 5,000 characters.",
    );
  const id = await ctx.db.insert("tasks", {
    ...args,
    contactId: linkedContactId,
    title,
    note,
    status: "open",
    createdAt: Date.now(),
  });
  if (conversationId && args.type === "follow_up")
    await refreshFollowUp(ctx, conversationId);
  return id;
}

export function scheduleConversationFollowUp(
  ctx: MutationCtx,
  args: Omit<TaskInput, "type"> & { conversationId: Id<"conversations"> },
) {
  return createTask(ctx, { ...args, type: "follow_up" });
}

export async function completeTask(
  ctx: MutationCtx,
  task: Doc<"tasks">,
  actor: Actor,
) {
  if (task.status !== "open") return;
  const at = Date.now();
  await ctx.db.patch(task._id, { status: "done", completedAt: at });
  if (task.type === "follow_up" && task.conversationId)
    await refreshFollowUp(ctx, task.conversationId);
  await recordEvent(ctx, {
    businessId: task.businessId,
    contactId: task.contactId,
    conversationId: task.conversationId,
    type: "task.completed",
    at,
    actorUserId: actor.userId,
    showInFeed: true,
    summary: `Completed task: ${task.title}.`,
  });
}
