import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { fail } from "../lib/errors";
import type { Actor } from "./tenancy";

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Every place where Agent A's code waits on an Agent B contract (spec §5.3, §5.8) that is not
// on master yet. Each hook either does nothing or FAILS CLOSED; none re-implements B's logic.
// When B's helper lands, replace the body with the one-line call in its TODO and delete the
// fallback. Tracked in docs/dashboard/sync-a.md (REQ-A-1, REQ-A-3, REQ-A-4).
// ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Plan gate for live (non-demo) sends, used by checkSendability step 4.
 * FAILS CLOSED: returns false until B0.4 lands `plans/lib.requireCanSendLive`.
 * TODO(B0.4, REQ-A-1): `try { await requireCanSendLive(ctx, business); return true } catch (e) { if (isAppError(e, "PLAN_LIMIT")) return false; throw e }`
 */
export async function canSendLive(_ctx: QueryCtx | MutationCtx, _business: Doc<"businesses">): Promise<boolean> {
  void _ctx;
  void _business;
  return false;
}

/** Plan contact limit for new contacts. NO-OP until B0.4 (no public function creates contacts yet).
 * TODO(B0.4, REQ-A-1): `await requireWithinLimit(ctx, business, "contacts", nextCount)` */
export async function requireContactCapacity(_ctx: MutationCtx, _business: Doc<"businesses">, _nextCount: number): Promise<void> {
  void _ctx;
  void _business;
  void _nextCount;
}

/**
 * `segment_builder` feature gate (basic plans allow 2 rules).
 * FAILS CLOSED: more than 2 rules → PLAN_LIMIT until B0.4 lands `plans/lib.requireFeature`.
 * TODO(B0.4, REQ-A-1): `if (ruleCount > 2) await requireFeature(ctx, business, "segment_builder")`
 */
export async function requireSegmentRuleAllowance(_ctx: QueryCtx | MutationCtx, _business: Doc<"businesses">, ruleCount: number): Promise<void> {
  void _ctx;
  void _business;
  if (ruleCount > 2) {
    fail("PLAN_LIMIT", "Segments with more than 2 rules need the full segment builder. Upgrade to add more rules.", {
      feature: "segment_builder", recommendedPlan: "growth",
    });
  }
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
