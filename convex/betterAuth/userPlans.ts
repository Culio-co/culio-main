import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { userPlan } from "./schema";

export const update = mutation({
    args: { users: v.array(v.object({ userId: v.string(), plan: userPlan })) },
    returns: v.null(),
    handler: async (ctx, { users }) => {
        for (const { userId, plan } of users) {
            const id = ctx.db.normalizeId("user", userId);
            if (!id) continue;
            const user = await ctx.db.get(id);
            if (user && (user.plan !== plan || user.Plan !== undefined)) {
                await ctx.db.patch(id, { plan, Plan: undefined });
            }
        }
        return null;
    },
});
