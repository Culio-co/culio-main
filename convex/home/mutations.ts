import { mutation } from "../_generated/server";
import { v } from "convex/values";
import { requirePermission } from "../core/tenancy";
export const acknowledgeWelcome = mutation({
  args: { businessId: v.id("businesses") },
  returns: v.null(),
  handler: async (ctx, { businessId }) => {
    const { business } = await requirePermission(ctx, businessId, "settings.manage");
    if (!business.welcomeSeenAt) await ctx.db.patch(businessId, { welcomeSeenAt: Date.now() });
    return null;
  },
});
export const dismissSetup = mutation({
  args: { businessId: v.id("businesses") },
  returns: v.null(),
  handler: async (ctx, { businessId }) => {
    await requirePermission(ctx, businessId, "settings.manage");
    await ctx.db.patch(businessId, { setupDismissedAt: Date.now() });
    return null;
  },
});
