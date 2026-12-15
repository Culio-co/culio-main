import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { internalQuery, query, type QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { authComponent } from "../auth";
import { billingSummaryForUser } from "../billing";
import { can } from "../core/permissions";
import { requirePermission } from "../core/tenancy";
import { LIVE_SMS_METRIC } from "../core/usage";
import { developmentBillingEnabled } from "../lib/developmentBilling";
import { fail } from "../lib/errors";
import { smsCreditPacks, plans, catalog as planCatalog } from "../lib/plans";
import { regionalPricing } from "../lib/regionalPricing";
import { tierProducts } from "../lib/tierPricing";
import { paidCheckoutTestAllowed } from "../lib/paidCheckoutTest";
import { getEntitlements } from "./lib";
import { getUsageState, periodStat } from "./usage";

const scope = { businessId: v.id("businesses") };
const pageArgs = { ...scope, paginationOpts: paginationOptsValidator };

async function workspaceBilling(ctx: QueryCtx, business: Doc<"businesses">) {
  const owner = await authComponent.getAnyUserById(ctx, business.ownerUserId);
  return billingSummaryForUser(ctx, business.ownerUserId, owner?.email ?? "");
}

export const overview = query({
  args: scope,
  handler: async (ctx, { businessId }) => {
    const { business, member } = await requirePermission(ctx, businessId, "billing.view");
    const [state, billing] = await Promise.all([getUsageState(ctx, business, true), workspaceBilling(ctx, business)]);
    const [messages, credits] = await Promise.all([
      periodStat(ctx, businessId, state.today, LIVE_SMS_METRIC), periodStat(ctx, businessId, state.today, "sms_credits_used"),
    ]);
    const owner = can(member.role, "billing.manage") && member.userId === business.ownerUserId;
    return {
      plan: state.entitlements.plan, status: state.entitlements.status, liveChannels: state.entitlements.features.live_channels,
      trialEndsAt: state.entitlements.trialEndsAt ?? null,
      limits: state.entitlements.limits, used: state.used, levels: state.levels,
      period: state.usage.period, whatsapp: state.usage.periodWhatsappMessages, smsSegments: state.usage.periodSmsSegments,
      smsMessages: messages.reduce((sum, row) => sum + row.count, 0),
      creditsUsed: credits.reduce((sum, row) => sum + row.sum, 0),
      credits: { balance: state.usage.smsCreditBalance, reserved: state.usage.smsCreditsReserved, available: state.available },
      account: {
        currentPeriodEnd: billing.currentPeriodEnd ?? null,
        cancelAtPeriodEnd: billing.cancelAtPeriodEnd, frequency: billing.frequency ?? null,
        prepaid: billing.prepaid, testAccess: billing.testAccess ?? false, hasAccess: billing.hasAccess,
        hasPortal: billing.canManageBilling && !billing.prepaid && !billing.testAccess, paymentIssue: ["past_due", "unpaid"].includes(billing.status),
      },
      canManage: owner, canGrantTestCredits: owner && developmentBillingEnabled(), packs: smsCreditPacks,
    };
  },
});

export const notices = query({
  args: scope,
  handler: async (ctx, { businessId }) => {
    const { business } = await requirePermission(ctx, businessId, "billing.view");
    const [state, billing] = await Promise.all([getUsageState(ctx, business), workspaceBilling(ctx, business)]);
    return { levels: state.levels, used: state.used, limits: state.entitlements.limits, available: state.available,
      paymentIssue: ["past_due", "unpaid"].includes(billing.status) };
  },
});

export const creditLedger = query({
  args: pageArgs,
  handler: async (ctx, { businessId, paginationOpts }) => {
    await requirePermission(ctx, businessId, "billing.view");
    const result = await ctx.db.query("smsCreditLedger").withIndex("by_business", q => q.eq("businessId", businessId))
      .order("desc").paginate({ ...paginationOpts, numItems: Math.min(50, paginationOpts.numItems) });
    return { ...result, page: result.page.map(({ _id, createdAt, reason, delta }) => ({ _id, createdAt, reason, delta })) };
  },
});

export const prepaidInvoices = query({
  args: pageArgs,
  handler: async (ctx, { businessId, paginationOpts }) => {
    const { business } = await requirePermission(ctx, businessId, "billing.view");
    const result = await ctx.db.query("billingPayments").withIndex("by_user", q => q.eq("userId", business.ownerUserId))
      .order("desc").filter(q => q.and(q.eq(q.field("currency"), "GHS"), q.neq(q.field("paidTest"), true)))
      .paginate({ ...paginationOpts, numItems: Math.min(25, paginationOpts.numItems), maximumRowsRead: 500 });
    return { ...result, page: result.page.map(({ _id, amount, currency, paidAt, accessUntil, frequency }) =>
      ({ _id, amount, currency, paidAt, accessUntil, frequency })) };
  },
});

export const portalOwner = internalQuery({
  args: scope,
  handler: async (ctx, { businessId }) => {
    const { business, user } = await requirePermission(ctx, businessId, "billing.manage");
    if (user._id !== business.ownerUserId) fail("FORBIDDEN", "Only the workspace owner may manage billing.");
    return user._id;
  },
});

export const catalog = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    const { business, member, user } = await requirePermission(ctx, businessId, "billing.view");
    const [profile, owner, account, entitlement] = await Promise.all([
      ctx.db.query("onboarding").withIndex("by_user", q => q.eq("userId", business.ownerUserId)).unique(),
      authComponent.getAnyUserById(ctx, business.ownerUserId),
      ctx.db.query("billing").withIndex("by_user", q => q.eq("userId", business.ownerUserId)).unique(),
      getEntitlements(ctx, business),
    ]);
    const pricing = regionalPricing(profile?.country, profile?.phone);
    const paidTest = paidCheckoutTestAllowed(owner?.email ?? "");
    const canManage = member.role === "owner" && user._id === business.ownerUserId;
    const portal = !!account?.customerId && !!account.subscriptionId &&
      ["active", "past_due", "unpaid", "trialing"].includes(account.status);
    const enabled = !!process.env.BACHS_WEBHOOK_SECRET && !!process.env.BACHS_API_KEY &&
      (process.env.BACHS_ENVIRONMENT === "sandbox" || process.env.BACHS_ENVIRONMENT === "production");
    const canStart = canManage && enabled && !pricing.issue && !paidTest;
    const tiers = !pricing.issue && pricing.currency === "USD" && !paidTest ? tierProducts(process.env) : [];
    const hasGrowthProducts = !!process.env.BACHS_CULIO_MONTHLY && !!process.env.BACHS_CULIO_ANNUAL;
    return {
      current: entitlement.plan, currency: pricing.currency, pricingIssue: pricing.issue, paidTest, canManage, portal,
      plans: plans.map(key => {
        const tier = (frequency: "monthly" | "annual") => tiers.find(product => product.tier === key && product.frequency === frequency)?.amount ?? null;
        const monthly = key === "growth" && !pricing.issue ? pricing.monthlyPrice : tier("monthly");
        const annual = key === "growth" && !pricing.issue ? pricing.annualTotal : tier("annual");
        const listed = key !== "growth" || pricing.currency === "GHS" || hasGrowthProducts;
        return {
          key, ...planCatalog(key), monthly, annual,
          canStartMonthly: listed && canStart && monthly !== null,
          canStartAnnual: listed && canStart && annual !== null,
          // Five years is a one-time prepaid Core payment, so it needs no subscription product.
          canStartFiveYear: key === "growth" && canStart,
        };
      }),
    };
  },
});
