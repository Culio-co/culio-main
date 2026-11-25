import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalAction, internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { audit, findActiveMember, requirePermission, requireUser } from "../core/tenancy";
import { fail } from "../lib/errors";
import { DAY, MINUTE } from "../lib/time";
import { activateMember } from "./members";
import { requireWithinLimit } from "../plans/lib";
import { lit } from "../schema/_shared";
import { listActiveMembers, getSettings } from "./lib";
import { verifyBranches } from "./branchSettings";

const manager = "team.manage";
const teamRole = lit("admin", "marketer", "agent", "analyst");
const workspace = { businessId: v.id("businesses") };
const invitation = { ...workspace, inviteId: v.id("invites") };
const memberArgs = { ...workspace, memberId: v.id("businessMembers") };

async function hashToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

function assertRole(actor: Doc<"businessMembers">["role"], target: Doc<"businessMembers">["role"]) {
  if (target === "owner" || (target === "admin" && actor !== "owner"))
    fail("FORBIDDEN", "Only the owner can manage admins. Use ownership transfer to change the owner.");
}

async function inviteRow(ctx: MutationCtx, businessId: Id<"businesses">, id: Id<"invites">) {
  const row = await ctx.db.get(id);
  if (!row || row.businessId !== businessId) fail("NOT_FOUND", "Invitation not found.");
  return row;
}

export const members = query({
  args: workspace,
  handler: async (ctx, { businessId }) => {
    await requirePermission(ctx, businessId, manager);
    return ctx.db.query("businessMembers").withIndex("by_business", q => q.eq("businessId", businessId)).collect();
  },
});

export const invites = query({
  args: workspace,
  handler: async (ctx, { businessId }) => {
    await requirePermission(ctx, businessId, manager);
    const rows = await ctx.db.query("invites").withIndex("by_business", q => q.eq("businessId", businessId)).order("desc").take(100);
    return rows.map(row => ({
      _id: row._id, email: row.email, role: row.role, branchIds: row.branchIds ?? [], expiresAt: row.expiresAt,
      status: row.status === "pending" && row.expiresAt <= Date.now() ? "expired" as const : row.status,
    }));
  },
});

async function issue(
  ctx: MutationCtx,
  business: Doc<"businesses">,
  userId: string,
  fields: Pick<Doc<"invites">, "email" | "role" | "branchIds">,
  existing?: Doc<"invites">,
) {
  const businessId = business._id;
  const now = Date.now();
  const active = await listActiveMembers(ctx, businessId);
  if (active.some(member => member.email.toLowerCase() === fields.email)) fail("CONFLICT", "This person is already a member.");
  const pending = await ctx.db.query("invites").withIndex("by_business", q => q.eq("businessId", businessId).eq("status", "pending")).collect();
  if (pending.some(row => row.email === fields.email && row.expiresAt > now && row._id !== existing?._id))
    fail("CONFLICT", "There is already a pending invitation for this address.");
  await requireWithinLimit(ctx, business, "seats", active.length + pending.filter(row => row.expiresAt > now && row._id !== existing?._id).length + 1);
  await verifyBranches(ctx, businessId, fields.branchIds ?? []);
  const token = crypto.randomUUID() + crypto.randomUUID();
  const values = {
    ...fields, tokenHash: await hashToken(token), invitedBy: userId, expiresAt: now + 7 * DAY,
    status: "pending" as const, lastSentAt: now,
  };
  const inviteId = existing?._id ?? await ctx.db.insert("invites", { ...values, businessId, createdAt: now });
  if (existing) await ctx.db.patch(existing._id, values);
  await ctx.scheduler.runAfter(0, internal.workspace.team.sendInvite, { inviteId, token });
  await audit(ctx, { businessId, actorType: "user", actorUserId: userId,
    action: existing ? "invite.resent" : "invite.created", entityType: "invite", entityId: inviteId, summary: "Team invitation issued.",
  });
  return inviteId;
}

export const invite = mutation({
  args: { ...workspace, email: v.string(), role: teamRole, branchIds: v.array(v.id("branches")) },
  handler: async (ctx, { businessId, email: input, role, branchIds }) => {
    const { user, member, business } = await requirePermission(ctx, businessId, manager);
    assertRole(member.role, role);
    const email = input.trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("VALIDATION", "Enter a valid email address.");
    return issue(ctx, business, user._id, { email, role, branchIds: [...new Set(branchIds)] });
  },
});

export const resendInvite = mutation({
  args: invitation,
  handler: async (ctx, { businessId, inviteId }) => {
    const { user, member, business } = await requirePermission(ctx, businessId, manager);
    const row = await inviteRow(ctx, businessId, inviteId);
    assertRole(member.role, row.role);
    if (row.status !== "pending" && row.status !== "expired") fail("VALIDATION", "This invitation can no longer be resent.");
    if (Date.now() - (row.lastSentAt ?? row.createdAt) < MINUTE) fail("RATE_LIMITED", "Wait one minute before resending this invitation.");
    return issue(ctx, business, user._id, { email: row.email, role: row.role, branchIds: row.branchIds ?? [] }, row);
  },
});

export const revokeInvite = mutation({
  args: invitation,
  handler: async (ctx, { businessId, inviteId }) => {
    const { user, member } = await requirePermission(ctx, businessId, manager);
    const row = await inviteRow(ctx, businessId, inviteId);
    assertRole(member.role, row.role);
    if (row.status !== "pending") fail("VALIDATION", "This invitation is no longer pending.");
    await ctx.db.patch(row._id, { status: "revoked" });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id,
      action: "invite.revoked", entityType: "invite", entityId: inviteId, summary: "Team invitation revoked.",
    });
  },
});

export const acceptInvite = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireUser(ctx);
    if (!/^[a-f0-9-]{72}$/.test(token)) fail("NOT_FOUND", "This invitation is unavailable.");
    const tokenHash = await hashToken(token);
    const row = await ctx.db.query("invites").withIndex("by_token", q => q.eq("tokenHash", tokenHash)).unique();
    if (!row || row.status !== "pending" || row.expiresAt <= Date.now() || row.role === "owner")
      fail("NOT_FOUND", "This invitation is unavailable.");
    if (row.email !== user.email.trim().toLowerCase()) fail("FORBIDDEN", "Sign in with the verified email address that received this invitation.");
    const business = await ctx.db.get(row.businessId);
    if (!business || business.deletionRequestedAt !== undefined) fail("NOT_FOUND", "This invitation is unavailable.");
    const businessId = business._id;
    if (!await findActiveMember(ctx, businessId, user._id)) {
      await requireWithinLimit(ctx, business, "seats", (await listActiveMembers(ctx, businessId)).length + 1);
      const pendingAssignments = await ctx.db.query("conversations").withIndex("by_business_assignee_last", q =>
        q.eq("businessId", businessId).eq("assigneeUserId", user._id)).first();
      if (pendingAssignments) fail("CONFLICT", "Previous assignments are still being cleared. Try accepting again shortly.");
      const branches = await Promise.all((row.branchIds ?? []).map(id => ctx.db.get(id)));
      const branchIds = branches.flatMap(branch => branch?.businessId === businessId && !branch.archivedAt ? [branch._id] : []);
      await activateMember(ctx, { businessId, userId: user._id, name: user.name, email: user.email,
        role: row.role, branchIds, createdAt: Date.now() });
    }
    await ctx.db.patch(row._id, { status: "accepted", acceptedAt: Date.now() });
    const state = await ctx.db.query("userState").withIndex("by_user", q => q.eq("userId", user._id)).unique();
    if (state) await ctx.db.patch(state._id, { activeBusinessId: businessId });
    else await ctx.db.insert("userState", { userId: user._id, activeBusinessId: businessId });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id,
      action: "invite.accepted", entityType: "invite", entityId: row._id, summary: "Team invitation accepted.",
    });
    return businessId;
  },
});

export const deliveryData = internalQuery({
  args: { inviteId: v.id("invites"), tokenHash: v.string() },
  handler: async (ctx, { inviteId, tokenHash }) => {
    const row = await ctx.db.get(inviteId);
    if (!row || row.tokenHash !== tokenHash || row.status !== "pending" || row.expiresAt <= Date.now()) return null;
    const business = await ctx.db.get(row.businessId);
    return business && business.deletionRequestedAt === undefined ? { name: business.name, email: row.email } : null;
  },
});

export const sendInvite = internalAction({
  args: { inviteId: v.id("invites"), token: v.string(), attempt: v.optional(v.number()) },
  handler: async (ctx, { inviteId, token, attempt = 0 }) => {
    const tokenHash = await hashToken(token);
    const data: { name: string; email: string } | null = await ctx.runQuery(internal.workspace.team.deliveryData, { inviteId, tokenHash });
    if (!data) return;
    const { SITE_URL, RESEND_API_KEY, RESEND_FROM } = process.env;
    if (!SITE_URL || !RESEND_API_KEY || !RESEND_FROM) throw new Error("Invitation email delivery is not configured.");
    let response: Response | undefined;
    try {
      response = await fetch("https://api.resend.com/emails", {
        method: "POST", signal: AbortSignal.timeout(15000),
        headers: { Authorization: "Bearer " + RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": "invite-" + tokenHash },
        body: JSON.stringify({ from: RESEND_FROM, to: [data.email], subject: "You’re invited to a Culio workspace",
          text: `Join ${data.name} on Culio: ${new URL("/invite/" + token, SITE_URL)}\n\nThis invitation expires in seven days.` }),
      });
    } catch { /* Retry transport failures with the original idempotency key. */ }
    if (response?.ok) return;
    if (attempt < 3 && (!response || response.status === 429 || response.status >= 500)) {
      await ctx.scheduler.runAfter(30000 * 2 ** attempt, internal.workspace.team.sendInvite, { inviteId, token, attempt: attempt + 1 });
      return;
    }
    throw new Error("Invitation email delivery failed.");
  },
});

async function activeMember(ctx: QueryCtx, businessId: Id<"businesses">, memberId: Id<"businessMembers">) {
  const target = await ctx.db.get(memberId);
  if (!target || target.businessId !== businessId || target.status !== "active") fail("NOT_FOUND", "Active member not found.");
  return target;
}

export const changeRole = mutation({
  args: { ...memberArgs, role: teamRole, branchIds: v.array(v.id("branches")) },
  handler: async (ctx, { businessId, memberId, role, branchIds }) => {
    const { user, member } = await requirePermission(ctx, businessId, manager);
    const target = await activeMember(ctx, businessId, memberId);
    assertRole(member.role, target.role);
    assertRole(member.role, role);
    await verifyBranches(ctx, businessId, branchIds);
    await ctx.db.patch(memberId, { role, branchIds: [...new Set(branchIds)] });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "member.updated",
      entityType: "member", entityId: memberId, summary: "Team member permissions updated.", metadata: { role, branchIds },
    });
  },
});

export const removalImpact = query({
  args: memberArgs,
  handler: async (ctx, { businessId, memberId }) => {
    const { member } = await requirePermission(ctx, businessId, manager);
    const target = await activeMember(ctx, businessId, memberId);
    assertRole(member.role, target.role);
    const rows = await ctx.db.query("conversations").withIndex("by_business_assignee_last", q =>
      q.eq("businessId", businessId).eq("assigneeUserId", target.userId)).take(501);
    return { count: Math.min(500, rows.length), capped: rows.length > 500 };
  },
});

async function unassign(ctx: MutationCtx, businessId: Id<"businesses">, userId: string) {
  const rows = await ctx.db.query("conversations").withIndex("by_business_assignee_last", q =>
    q.eq("businessId", businessId).eq("assigneeUserId", userId)).take(101);
  for (const row of rows.slice(0, 100)) await ctx.db.patch(row._id, { assigneeUserId: null });
  if (rows.length > 100) await ctx.scheduler.runAfter(0, internal.workspace.team.unassignRemoved, { businessId, userId });
}

export const unassignRemoved = internalMutation({
  args: { ...workspace, userId: v.string() },
  handler: async (ctx, { businessId, userId }) => {
    if (!await findActiveMember(ctx, businessId, userId)) await unassign(ctx, businessId, userId);
  },
});

export const remove = mutation({
  args: memberArgs,
  handler: async (ctx, { businessId, memberId }) => {
    const { user, member } = await requirePermission(ctx, businessId, manager);
    const target = await activeMember(ctx, businessId, memberId);
    assertRole(member.role, target.role);
    await ctx.db.patch(memberId, { status: "removed", removedAt: Date.now() });
    const settings = await getSettings(ctx, businessId);
    if (settings.messaging.autoAssign.memberUserIds.includes(target.userId)) {
      const autoAssign = { ...settings.messaging.autoAssign, cursor: 0,
        memberUserIds: settings.messaging.autoAssign.memberUserIds.filter(id => id !== target.userId) };
      await ctx.db.patch(settings._id, { messaging: { ...settings.messaging, autoAssign }, updatedAt: Date.now() });
    }
    await unassign(ctx, businessId, target.userId);
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id,
      action: "member.removed", entityType: "member", entityId: memberId, summary: "Team member removed.",
    });
  },
});

export const transferOwnership = mutation({
  args: memberArgs,
  handler: async (ctx, { businessId, memberId }) => {
    const { user, member, business } = await requirePermission(ctx, businessId, "billing.manage");
    if (business.ownerUserId !== user._id) fail("FORBIDDEN", "Only the workspace owner can transfer ownership.");
    const target = await activeMember(ctx, businessId, memberId);
    if (member._id === target._id || target.role === "owner") fail("VALIDATION", "Choose a different member.");
    await ctx.db.patch(member._id, { role: "admin" });
    await ctx.db.patch(target._id, { role: "owner" });
    await ctx.db.patch(businessId, { ownerUserId: target.userId, updatedAt: Date.now() });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id,
      action: "member.ownership_transferred", entityType: "member", entityId: memberId, summary: "Workspace ownership transferred.",
    });
  },
});
