import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { isAppError } from "../lib/errors";
import { notify } from "../notifications/lib";
import { requireCanSendLive, requireFeature, requireWithinLimit } from "../plans/lib";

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

export type TeamNotification = Parameters<typeof notify>[1];

/** In-app/email notification through Agent B's `notifications/lib.notify` (REQ-A-4). */
export async function notifyTeam(ctx: MutationCtx, notification: TeamNotification): Promise<void> {
  await notify(ctx, notification);
}
