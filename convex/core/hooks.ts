import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { isAppError } from "../lib/errors";
import { notify } from "../notifications/lib";
import { requireCanSendLive, requireFeature, requireWithinLimit } from "../plans/lib";
import type { Actor } from "./tenancy";

// Phase 0 plan hooks are provided by the workspace domain (REQ-A-1).
export async function canSendLive(ctx: QueryCtx | MutationCtx, business: Doc<"businesses">): Promise<boolean> {
  try {
    await requireCanSendLive(ctx, business);
    return true;
  } catch (error) {
    if (isAppError(error, "PLAN_LIMIT")) return false;
    throw error;
  }
}

export async function requireContactCapacity(ctx: MutationCtx, business: Doc<"businesses">, nextCount: number): Promise<void> {
  await requireWithinLimit(ctx, business, "contacts", nextCount);
}

export async function requireSegmentRuleAllowance(ctx: QueryCtx | MutationCtx, business: Doc<"businesses">, ruleCount: number): Promise<void> {
  if (ruleCount > 2) await requireFeature(ctx, business, "segment_builder");
}

/** Auto-assignment of an unassigned conversation after an inbound message (§5.6 inbound step).
 * NO-OP: the conversation stays unassigned. TODO(B2.1, REQ-A-3): `await assignConversation(ctx, { conversationId, assigneeUserId: "auto", actor })` */
export async function autoAssignConversation(_ctx: MutationCtx, _args: { conversationId: Id<"conversations">; actor: Actor }): Promise<void> {
  void _ctx;
  void _args;
}

/** Capture-link assignee on the first inbound message. NO-OP until inbox/lib lands.
 * TODO(B1.5, REQ-A-3): `await assignConversation(ctx, { conversationId, assigneeUserId: userId, actor })` */
export async function assignConversationTo(_ctx: MutationCtx, _args: { conversationId: Id<"conversations">; userId: string; actor: Actor }): Promise<void> {
  void _ctx;
  void _args;
}

export type TeamNotification = Parameters<typeof notify>[1];

/** In-app/email notification through Agent B's `notifications/lib.notify` (REQ-A-4). */
export async function notifyTeam(ctx: MutationCtx, notification: TeamNotification): Promise<void> {
  await notify(ctx, notification);
}
