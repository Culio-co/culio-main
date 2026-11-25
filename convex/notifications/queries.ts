import { v } from "convex/values";
import { query } from "../_generated/server";
import { requireMember } from "../core/tenancy";
import { platformTables } from "../schema/platform";
import { preferences } from "./lib";
export const recent = query({
  args: { businessId: v.id("businesses") },
  returns: v.object({
    items: v.array(
      v.object({
        ...platformTables.notifications.validator.fields,
        _id: v.id("notifications"),
        _creationTime: v.number(),
      }),
    ),
    unread: v.number(),
    capped: v.boolean(),
    readThrough: v.number(),
  }),
  handler: async (ctx, { businessId }) => {
    const { user } = await requireMember(ctx, businessId);
    const readThrough = (await preferences(ctx, businessId, user._id))?.readThrough ?? 0;
    const items = await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", user._id).eq("businessId", businessId))
      .order("desc")
      .take(100);
    const unread = items.filter((n) => !n.readAt && n.createdAt > readThrough).length;
    return {
      items: items.slice(0, 25),
      unread,
      capped: items.length === 100 && items[99].createdAt > readThrough,
      readThrough,
    };
  },
});
