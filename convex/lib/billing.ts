import { v, type Infer } from "convex/values";
import type { TierProduct } from "./tierPricing.ts";

export type BillingFrequency = "monthly" | "annual";
export const coreBillingPeriod = v.union(v.literal("monthly"), v.literal("annual"), v.literal("five-year"));
export type CoreBillingPeriod = Infer<typeof coreBillingPeriod>;
export type BillingSummary = {
    plan: "free" | "culio" | "enterprise" | "starter" | "pro";
    status: string;
    hasAccess: boolean;
    frequency?: CoreBillingPeriod;
    currentPeriodEnd?: number;
    cancelAtPeriodEnd: boolean;
    canManageBilling: boolean;
    devAccessOverride?: boolean;
    prepaid: boolean;
    testAccess?: boolean;
};

export function effectivePaidAccess(record: { status: string; currentPeriodEnd?: number; prepaidUntil?: number; devAccessOverride?: boolean } | null, allowOverride: boolean, now = Date.now()) {
    return allowOverride && typeof record?.devAccessOverride === "boolean" ? record.devAccessOverride : hasPaidAccess(record, now);
}

export function hasPaidAccess(record: { status: string; currentPeriodEnd?: number; prepaidUntil?: number } | null, now = Date.now()) {
    return (typeof record?.prepaidUntil === "number" && record.prepaidUntil > now)
        || (record?.status === "active" && typeof record.currentPeriodEnd === "number" && record.currentPeriodEnd > now);
}

export function shouldApplySubscription(current: { subscriptionId?: string; subscriptionCreatedAt?: number; eventCreatedAt: number }, incoming: { subscriptionId: string; subscriptionCreatedAt: number; eventCreatedAt: number }) {
    return incoming.subscriptionCreatedAt > (current.subscriptionCreatedAt ?? 0)
        || (current.subscriptionId === incoming.subscriptionId && incoming.eventCreatedAt >= current.eventCreatedAt);
}

export function record(value: unknown): Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function timestamp(value: unknown) {
    const time = typeof value === "string" ? Date.parse(value) : NaN;
    if (!Number.isFinite(time)) throw new Error("Missing or invalid billing timestamp");
    return time;
}

// Only the server's catalog can grant access; unknown products never become paid plans.
export function subscriptionSnapshot(value: unknown, products: { monthly?: string; annual?: string }, tiers: TierProduct[] = []) {
    const sub = record(value);
    const productId = sub.product_id ?? record(sub.product).id;
    const tier = tiers.find(item => item.productId === productId);
    const frequency: BillingFrequency = tier?.frequency ?? (typeof productId === "string" && productId === products.monthly ? "monthly" :
        typeof productId === "string" && productId === products.annual ? "annual" : (() => { throw new Error("Unknown billing product"); })());
    const amount = tier?.amount ?? (frequency === "monthly" ? 49 : 468);
    const cycle = record(sub.billing_cycle);
    if (sub.currency !== "USD" || Number(sub.amount) !== amount || cycle.interval !== (frequency === "monthly" ? "month" : "year") || cycle.frequency !== 1 || sub.quantity !== 1) throw new Error("Subscription does not match the Culio catalog");
    const status = sub.status;
    if (typeof status !== "string" || !["active", "trialing", "past_due", "unpaid", "canceled"].includes(status)) throw new Error("Unknown subscription status");
    const subscriptionId = sub.id ?? sub.subscription_id;
    const customerId = record(sub.customer).customer_id;
    if (typeof subscriptionId !== "string" || typeof customerId !== "string") throw new Error("Missing billing identity");
    const metadata = record(sub.metadata);
    return {
        subscriptionId, customerId, frequency, status,
        ...(tier ? { tier: tier.tier, productId: tier.productId, amount } : {}),
        currentPeriodEnd: timestamp(sub.current_period_end),
        subscriptionCreatedAt: timestamp(sub.created_at),
        cancelAtPeriodEnd: sub.cancel_at_period_end === true,
        userId: typeof metadata.user_id === "string" ? metadata.user_id : undefined,
        attemptId: typeof metadata.checkout_attempt_id === "string" ? metadata.checkout_attempt_id : undefined,
    };
}
