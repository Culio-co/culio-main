import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { components } from "../_generated/api";
import { mutation, query } from "../_generated/server";
import { audit, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";

const scope = { businessId: v.id("businesses") };

export const account = query({
  args: scope,
  handler: async (ctx, { businessId }) => {
    const { user, member } = await requirePermission(ctx, businessId, "settings.manage");
    return { name: user.name, email: user.email, role: member.role };
  },
});

export const recentAudit = query({
  args: { ...scope, paginationOpts: paginationOptsValidator },
  handler: async (ctx, { businessId, paginationOpts }) => {
    await requirePermission(ctx, businessId, "settings.manage");
    const result = await ctx.db.query("auditLog").withIndex("by_business_time", q => q.eq("businessId", businessId))
      .order("desc").paginate({ ...paginationOpts, numItems: Math.min(30, paginationOpts.numItems) });
    return { ...result, page: result.page.map(({ _id, at, action, summary, actorType }) => ({ _id, at, action, summary, actorType })) };
  },
});

export const revokeOtherSessions = mutation({
  args: scope,
  handler: async (ctx, { businessId }) => {
    const { user } = await requirePermission(ctx, businessId, "settings.manage", { allowLocked: true });
    const sessionId = (await ctx.auth.getUserIdentity())?.sessionId;
    if (typeof sessionId !== "string" || !sessionId) fail("UNAUTHENTICATED", "Sign in again to manage sessions.");
    let cursor: string | null = null;
    let count = 0;
    for (;;) {
      const result: { isDone: boolean; continueCursor: string; count: number } = await ctx.runMutation(components.betterAuth.adapter.deleteMany, {
        input: { model: "session", where: [
          { field: "userId", value: user._id }, { field: "_id", operator: "not_in", value: [sessionId] },
        ] },
        paginationOpts: { cursor, numItems: 50 },
      });
      count += result.count;
      if (result.isDone) break;
      cursor = result.continueCursor;
    }
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "security.sessions_revoked",
      entityType: "account", summary: "Signed out other sessions.", metadata: { count } });
    return count;
  },
});
