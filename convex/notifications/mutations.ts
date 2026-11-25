import { v } from "convex/values";
import { mutation } from "../_generated/server";
import { requireMember } from "../core/tenancy";
import { preferences } from "./lib";
export const markAllRead = mutation({
  args: { businessId: v.id("businesses") },
  returns: v.null(),
  handler: async (ctx, { businessId }) => {
    const { user } = await requireMember(ctx, businessId);
    const prefs = await preferences(ctx, businessId, user._id);
    const readThrough = Date.now();
    if (prefs) await ctx.db.patch(prefs._id, { readThrough });
    else await ctx.db.insert("notificationPrefs", { businessId, userId: user._id, prefs: {}, readThrough });
    return null;
  },
});
