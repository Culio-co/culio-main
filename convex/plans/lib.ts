import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { billingSummaryForUser } from "../billing";
import { authComponent } from "../auth";
import { developmentBillingEnabled } from "../lib/developmentBilling";
import { fail } from "../lib/errors";
import { catalog, plans, type Feature, type LimitKey, type PlanKey } from "../lib/plans";

export type { PlanKey, Feature, LimitKey };
type Business = Doc<"businesses">;
export async function getEntitlements(ctx: QueryCtx, business: Business) {
  const owner = await authComponent.getAnyUserById(ctx, business.ownerUserId);
  const billing = await billingSummaryForUser(ctx, business.ownerUserId, owner?.email ?? "");
  const override = developmentBillingEnabled()
    ? plans.find((key) => key === process.env.CULIO_DEV_PLAN)
    : undefined;
  const plan: PlanKey =
    override ?? (billing.hasAccess ? (billing.plan === "enterprise" ? "business" : billing.plan === "starter" || billing.plan === "pro" ? billing.plan : "growth") : "trial");
  const status =
    !override && billing.status === "past_due"
      ? ("past_due" as const)
      : plan !== "trial"
        ? ("active" as const)
        : Date.now() < business.trialEndsAt
          ? ("trialing" as const)
          : ("trial_expired" as const);
  const billingFrequency = !override && !billing.devAccessOverride && !billing.testAccess && billing.hasAccess
    ? billing.frequency
    : undefined;
  return {
    plan, status, ...catalog(plan),
    ...(plan === "trial" ? { trialEndsAt: business.trialEndsAt } : {}),
    ...(billingFrequency ? { billingFrequency } : {}),
  };
}
export async function requireFeature(ctx: QueryCtx, business: Business, feature: Feature) {
  const { plan, features } = await getEntitlements(ctx, business);
  if (!features[feature])
    fail("PLAN_LIMIT", "Your plan does not include this feature.", {
      feature,
      plan,
      recommendedPlan: plans.find((p) => p !== "trial" && catalog(p).features[feature]),
    });
}
export async function requireWithinLimit(ctx: QueryCtx, business: Business, limit: LimitKey, nextValue: number) {
  const { plan, limits } = await getEntitlements(ctx, business);
  const max = limits[limit];
  if (max !== null && nextValue > max)
    fail("PLAN_LIMIT", `Your plan allows up to ${max} ${limit}.`, {
      limit,
      max,
      plan,
      recommendedPlan: plans.find((p) => {
        const n = catalog(p).limits[limit];
        return n === null || n >= nextValue;
      }),
    });
}
export async function requireCanSendLive(ctx: QueryCtx, business: Business) {
  const { plan, status, features } = await getEntitlements(ctx, business);
  if (!features.live_channels || status === "past_due" || status === "trial_expired") {
    fail("PLAN_LIMIT", "An active paid plan is required to send live messages.", {
      plan,
      feature: "live_channels",
      recommendedPlan: "starter",
    });
  }
}
