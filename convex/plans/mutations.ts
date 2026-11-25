import { v } from "convex/values";
import { mutation } from "../_generated/server";
import { audit, requirePermission } from "../core/tenancy";
import { grantSmsCredits } from "../core/usage";
import { developmentBillingEnabled } from "../lib/developmentBilling";
import { fail } from "../lib/errors";

export const devGrantCredits = mutation({
  args: { businessId: v.id("businesses"), amount: v.number(), requestId: v.string() },
  returns: v.null(),
  handler: async (ctx, { businessId, amount, requestId }) => {
    const { user, business } = await requirePermission(ctx, businessId, "billing.manage");
    if (user._id !== business.ownerUserId || !developmentBillingEnabled())
      fail("FORBIDDEN", "Test credit grants are available to owners on the sandbox deployment.");
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1000 || !/^[a-f0-9-]{36}$/.test(requestId))
      fail("VALIDATION", "Enter a whole number of credits from 1 to 1,000.");
    const paymentRef = "sandbox-grant:" + requestId;
    const previous = await ctx.db.query("smsCreditLedger").withIndex("by_business_payment", q =>
      q.eq("businessId", businessId).eq("paymentRef", paymentRef)).unique();
    if (previous) {
      if (previous.delta !== amount || previous.createdBy !== user._id) fail("CONFLICT", "This grant request was already used.");
      return null;
    }
    await grantSmsCredits(ctx, { businessId, amount, paymentRef, createdBy: user._id });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "billing.test_credits_granted",
      entityType: "billing", summary: "Granted sandbox SMS credits.", metadata: { amount } });
    return null;
  },
});
