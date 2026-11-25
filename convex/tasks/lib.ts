import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { findActiveMember } from "../core/tenancy";
import { fail } from "../lib/errors";

export async function createTask(
  ctx: MutationCtx,
  args: Pick<
    Doc<"tasks">,
    "businessId" | "type" | "title" | "dueAt" | "assigneeUserId" | "contactId" | "conversationId" | "createdBy"
  >,
): Promise<Id<"tasks">> {
  const { businessId, assigneeUserId, contactId, conversationId } = args;
  if (!(await findActiveMember(ctx, businessId, assigneeUserId))) fail("NOT_FOUND", "This member is unavailable.");
  const contact = contactId ? await ctx.db.get(contactId) : null;
  if (contactId && (!contact || contact.businessId !== businessId || contact.deletedAt))
    fail("NOT_FOUND", "This contact is unavailable.");
  const conversation = conversationId ? await ctx.db.get(conversationId) : null;
  if (
    conversationId &&
    (!conversation ||
      conversation.businessId !== businessId ||
      (contactId && contactId !== conversation.contactId))
  )
    fail("NOT_FOUND", "This conversation is unavailable.");
  if (!args.title.trim() || !Number.isFinite(args.dueAt)) fail("VALIDATION", "Enter a task title and a due date.");
  return ctx.db.insert("tasks", { ...args, title: args.title.trim(), status: "open", createdAt: Date.now() });
}
