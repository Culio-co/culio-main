import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { isAppError } from "../lib/errors";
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

export type TeamNotification = {
  businessId: Id<"businesses">;
  to: { userIds?: string[]; permission?: "inbox.manage" | "templates.manage" | "channels.manage" | "campaigns.manage" };
  type: string; title: string; body?: string; href: string; severity?: "info" | "warning" | "critical";
};

/** In-app/email notification (§5.8 `notify`). NO-OP: nothing is sent. TODO(B0.5, REQ-A-4): `await notify(ctx, notification)` */
export async function notifyTeam(_ctx: MutationCtx, _notification: TeamNotification): Promise<void> {
  void _ctx;
  void _notification;
}
