import type { Value } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { authComponent } from "../auth";
import { fail } from "../lib/errors";
import { can, ROLE_LABELS, type Permission } from "./permissions";

// Spec §5.1. Every public function that touches tenant data calls requireMember or
// requirePermission first. Internal functions take businessId and trust the caller.

export { can, type Permission, type Role } from "./permissions";

export type AuthUser = NonNullable<Awaited<ReturnType<typeof authComponent.safeGetAuthUser>>>;
export type Membership = { user: AuthUser; member: Doc<"businessMembers">; business: Doc<"businesses"> };

/** Who performed a kernel write. `userId` is the Better Auth user id when a person acted. */
export type Actor = {
  type: "user" | "system" | "automation" | "api" | "customer" | "import";
  userId?: string;
};

const NOT_FOUND_MESSAGE = "This workspace doesn't exist or you no longer have access to it.";

/** Signed-in user with a verified email. Throws UNAUTHENTICATED / FORBIDDEN. */
export async function requireUser(ctx: QueryCtx | MutationCtx): Promise<AuthUser> {
  const user = await authComponent.safeGetAuthUser(ctx);
  if (!user) fail("UNAUTHENTICATED", "Sign in to continue.");
  if (!user.emailVerified) fail("FORBIDDEN", "Verify your email before continuing.");
  return user;
}

/** The active membership of `userId` in `businessId`, or null. */
export async function findActiveMember(ctx: QueryCtx | MutationCtx, businessId: Id<"businesses">, userId: string) {
  const rows = await ctx.db.query("businessMembers")
    .withIndex("by_business_user", q => q.eq("businessId", businessId).eq("userId", userId))
    .collect();
  return rows.find(row => row.status === "active") ?? null;
}

/** Active membership of the current user. Non-members get NOT_FOUND (never reveal that a business exists). */
export async function requireMember(
  ctx: QueryCtx | MutationCtx, businessId: Id<"businesses">, options?: { allowLocked?: boolean },
): Promise<Membership> {
  const user = await requireUser(ctx);
  const member = await findActiveMember(ctx, businessId, user._id);
  if (!member) fail("NOT_FOUND", NOT_FOUND_MESSAGE);
  const business = await ctx.db.get(businessId);
  if (!business) fail("NOT_FOUND", NOT_FOUND_MESSAGE);
  if ("scheduler" in ctx && business.deletionRequestedAt !== undefined && !options?.allowLocked)
    fail("CONFLICT", "This workspace is read-only while support reviews its deletion request.");
  return { user, member, business };
}

/** requireMember plus the §5.2 permission check. Members without it get FORBIDDEN. */
export async function requirePermission(
  ctx: QueryCtx | MutationCtx, businessId: Id<"businesses">, permission: Permission, options?: { allowLocked?: boolean },
): Promise<Membership> {
  const membership = await requireMember(ctx, businessId, options);
  if (!can(membership.member.role, permission)) {
    fail("FORBIDDEN", `Your role (${ROLE_LABELS[membership.member.role]}) can't do this. Ask an owner or admin for access.`, { permission });
  }
  return membership;
}

export type AuditEntry = {
  businessId: Id<"businesses">;
  actorType: Doc<"auditLog">["actorType"];
  actorUserId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  metadata?: Record<string, Value | undefined>;
};

/** Appends to the business audit log (exports, deletions, role, consent and channel changes, launches). */
export async function audit(ctx: MutationCtx, entry: AuditEntry): Promise<void> {
  await ctx.db.insert("auditLog", {
    businessId: entry.businessId, actorType: entry.actorType, actorUserId: entry.actorUserId,
    action: entry.action, entityType: entry.entityType, entityId: entry.entityId, summary: entry.summary,
    metadata: entry.metadata === undefined ? undefined : withoutUndefined(entry.metadata), at: Date.now(),
  });
}

/** Maps a kernel actor onto the audit log's actor types. */
export function auditActor(actor: Actor): { actorType: Doc<"auditLog">["actorType"]; actorUserId?: string } {
  if (actor.type === "user" || (actor.type === "import" && actor.userId)) return { actorType: "user", actorUserId: actor.userId };
  if (actor.type === "automation" || actor.type === "api") return { actorType: actor.type, actorUserId: actor.userId };
  return { actorType: "system" };
}

export function withoutUndefined<T extends Record<string, unknown>>(value: T): { [K in keyof T]: Exclude<T[K], undefined> } {
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) if (entry !== undefined) result[key] = entry;
  return result as { [K in keyof T]: Exclude<T[K], undefined> };
}
