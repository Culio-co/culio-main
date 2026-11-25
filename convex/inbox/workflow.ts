import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { mutation, query, type QueryCtx } from "../_generated/server";
import { can, requirePermission, audit } from "../core/tenancy";
import { fail } from "../lib/errors";
import { lit } from "../schema/_shared";
import { getSettings, listActiveMembers } from "../workspace/lib";

const scope = { businessId: v.id("businesses") };
const mode = lit("none", "round_robin", "branch");
const member = v.object({ value: v.string(), label: v.string() });
const policy = { mode, memberUserIds: v.array(v.string()) };

async function eligibleMembers(ctx: QueryCtx, businessId: Id<"businesses">) {
  return (await listActiveMembers(ctx, businessId))
    .filter(row => can(row.role, "inbox.manage"))
    .map(row => ({ value: row.userId, label: row.name }))
    .sort((a, b) => a.label.localeCompare(b.label) || a.value.localeCompare(b.value));
}

export const members = query({
  args: scope,
  returns: v.array(member),
  handler: async (ctx, { businessId }) => {
    await requirePermission(ctx, businessId, "inbox.manage");
    return eligibleMembers(ctx, businessId);
  },
});

export const assignmentPolicy = query({
  args: scope,
  returns: v.object({ ...policy, members: v.array(member) }),
  handler: async (ctx, { businessId }) => {
    await requirePermission(ctx, businessId, "settings.manage");
    const [settings, members] = await Promise.all([
      ctx.db.query("businessSettings").withIndex("by_business", q => q.eq("businessId", businessId)).unique(),
      eligibleMembers(ctx, businessId),
    ]);
    const { mode, memberUserIds } = settings?.messaging.autoAssign ?? { mode: "none" as const, memberUserIds: [] };
    return { mode, memberUserIds, members };
  },
});

export const setAssignmentPolicy = mutation({
  args: { ...scope, ...policy },
  returns: v.null(),
  handler: async (ctx, { businessId, mode, memberUserIds }) => {
    const { user } = await requirePermission(ctx, businessId, "settings.manage");
    const ids = mode === "round_robin" ? [...new Set(memberUserIds)] : [];
    if (mode === "round_robin" && (!ids.length || ids.length > 100))
      fail("VALIDATION", "Choose between 1 and 100 eligible team members.");
    if (ids.length) {
      const eligible = new Set((await eligibleMembers(ctx, businessId)).map(row => row.value));
      if (ids.some(id => !eligible.has(id))) fail("VALIDATION", "Choose active team members with Inbox access.");
    }
    const settings = await getSettings(ctx, businessId);
    const previous = settings.messaging.autoAssign;
    if (previous.mode === mode && previous.memberUserIds.length === ids.length &&
      previous.memberUserIds.every((id, index) => id === ids[index])) return null;
    await ctx.db.patch(settings._id, {
      messaging: { ...settings.messaging, autoAssign: { mode, memberUserIds: ids, cursor: 0 } },
      updatedAt: Date.now(),
    });
    await audit(ctx, {
      businessId, actorType: "user", actorUserId: user._id, action: "inbox.assignment_policy_updated",
      entityType: "business", entityId: businessId, summary: "Updated the Inbox auto-assignment policy.",
      metadata: { mode, memberUserIds: ids },
    });
    return null;
  },
});