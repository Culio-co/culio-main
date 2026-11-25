import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery, mutation, query, type QueryCtx } from "./_generated/server";
import { notify } from "./notifications/lib";
import { authComponent } from "./auth";
import { effectivePaidAccess, shouldApplySubscription, type BillingSummary } from "./lib/billing";
import { developmentBillingEnabled } from "./lib/developmentBilling";
import { regionalPricing } from "./lib/regionalPricing";
import { prepaidExpiry, prepaidPrice } from "./lib/prepaidBilling";
import { parseCheckoutReference } from "./lib/checkoutReturn";
import { latestFreeCheckoutAccess } from "./freeCheckout";
import { freeCheckoutAllowed } from "./lib/freeCheckout";
import { paidCheckoutTestAccessMs, paidCheckoutTestAllowed, paidCheckoutTestAmount } from "./lib/paidCheckoutTest";

export const getPricing = query({
    args: {},
    handler: async ctx => {
        const user = await authComponent.getAuthUser(ctx);
        if (!user.emailVerified) throw new ConvexError("Verify your email first.");
        const profile = await ctx.db.query("onboarding").withIndex("by_user", q => q.eq("userId", user._id)).unique();
        return { ...regionalPricing(profile?.country, profile?.phone), paidTest: paidCheckoutTestAllowed(user.email) };
    },
});

export async function billingSummaryForUser(ctx: QueryCtx, userId: string, email: string): Promise<BillingSummary> {
    const row = await ctx.db.query("billing").withIndex("by_user", q => q.eq("userId", userId)).unique();
    const devControls = developmentBillingEnabled();
    const override = devControls ? row?.devAccessOverride : undefined;
    const now = Date.now();
    const paidAccess = effectivePaidAccess(row, devControls, now);
    const prepaid = (row?.prepaidUntil ?? 0) > now;
    const freeTest = override === undefined && !paidAccess && freeCheckoutAllowed(email)
        ? await latestFreeCheckoutAccess(ctx, userId, email.toLowerCase())
        : null;
    const testUntil = override === undefined && !paidAccess
        ? Math.max(freeTest?.accessUntil ?? 0, row?.paidTestUntil ?? 0)
        : 0;
    const testAccess = testUntil > now;
    const hasAccess = paidAccess || testAccess;
    const paidPeriodEnd = prepaid
        ? Math.max(row?.prepaidUntil ?? 0, row?.status === "active" ? row.currentPeriodEnd ?? 0 : 0)
        : row?.currentPeriodEnd;
    return {
        plan: hasAccess ? row?.plan === "enterprise" ? "enterprise" : "culio" : "free",
        status: override === undefined ? prepaid || testAccess ? "active" : row?.status ?? "inactive" : override ? "active" : "inactive",
        hasAccess, frequency: row?.frequency,
        currentPeriodEnd: override === undefined ? testAccess ? testUntil : paidPeriodEnd : undefined,
        cancelAtPeriodEnd: row?.cancelAtPeriodEnd ?? false,
        canManageBilling: !!row?.customerId, devAccessOverride: override, prepaid, testAccess,
    };
}

export const getMine = query({
    args: {},
    handler: async (ctx): Promise<BillingSummary> => {
        const user = await authComponent.getAuthUser(ctx);
        if (!user.emailVerified) throw new ConvexError("Verify your email first.");
        return billingSummaryForUser(ctx, user._id, user.email);
    },
});

export const setDevelopmentAccess = mutation({
    args: { paid: v.union(v.boolean(), v.null()) },
    handler: async (ctx, { paid }) => {
        if (!developmentBillingEnabled()) throw new ConvexError("This control is unavailable.");
        const user = await authComponent.getAuthUser(ctx);
        if (!user.emailVerified) throw new ConvexError("Verify your email first.");
        const row = await ctx.db.query("billing").withIndex("by_user", q => q.eq("userId", user._id)).unique();
        if (row) await ctx.db.patch(row._id, { devAccessOverride: paid ?? undefined });
        else if (paid !== null) await ctx.db.insert("billing", { userId: user._id, plan: "free", status: "inactive", cancelAtPeriodEnd: false, eventCreatedAt: 0, updatedAt: Date.now(), devAccessOverride: paid });
    },
});

export const getAccount = internalQuery({
    args: { userId: v.string() },
    handler: (ctx, { userId }) => ctx.db.query("billing").withIndex("by_user", q => q.eq("userId", userId)).unique(),
});

export const reserveCheckout = internalMutation({
    args: { userId: v.string(), frequency: v.union(v.literal("monthly"), v.literal("annual")), currency: v.union(v.literal("USD"), v.literal("GHS")), successUrl: v.optional(v.string()), paidTest: v.optional(v.literal(true)) },
    handler: async (ctx, { userId, frequency, currency, successUrl, paidTest }) => {
        const account = await ctx.db.query("billing").withIndex("by_user", q => q.eq("userId", userId)).unique();
        // Recovery, cancellation, and cadence changes belong in the portal, not a second subscription.
        if (!paidTest && account?.subscriptionId && ["active", "past_due", "unpaid", "trialing"].includes(account.status)) return { portal: true as const, customerId: account.customerId };
        const findLatest = (planCurrency: "USD" | "GHS" | undefined) => ctx.db
            .query("billingCheckouts")
            .withIndex("by_plan", q => q.eq("userId", userId).eq("frequency", frequency).eq("currency", planCurrency).eq("paidTest", paidTest))
            .order("desc")
            .first();
        // Checkouts created before regional pricing were USD and did not store a currency.
        const previous = await findLatest(currency) ?? (!paidTest && currency === "USD" ? await findLatest(undefined) : null);
        const now = Date.now();
        if (previous && previous.expiresAt > now && previous.state !== "failed" && previous.state !== "completed") {
            if (previous.state === "creating" && now - previous.createdAt < 30_000) throw new ConvexError("Checkout is being prepared. Please try again in a moment.");
            return { portal: false as const, attempt: previous, customerId: account?.customerId };
        }
        if (!account) await ctx.db.insert("billing", { userId, plan: "free", status: "inactive", cancelAtPeriodEnd: false, eventCreatedAt: 0, updatedAt: now });
        const amount = paidTest ? paidCheckoutTestAmount : currency === "GHS" ? prepaidPrice(frequency) : frequency === "monthly" ? 49 : 468;
        const id = await ctx.db.insert("billingCheckouts", { userId, frequency, currency, amount, paidTest, state: "creating", expiresAt: now + 3_600_000, createdAt: now });
        if (successUrl) {
            const returnUrl = new URL(successUrl);
            // The hosted receipt can return without adding the provider's checkout ID.
            returnUrl.searchParams.set("attempt", id);
            await ctx.db.patch(id, { successUrl: returnUrl.href });
        }
        return { portal: false as const, attempt: (await ctx.db.get(id))!, customerId: account?.customerId };
    },
});

export const checkoutConfirmation = query({
    args: { reference: v.string() },
    handler: async (ctx, { reference }) => {
        const user = await authComponent.safeGetAuthUser(ctx);
        if (!user?.emailVerified || !parseCheckoutReference(reference)) return null;
        if (freeCheckoutAllowed(user.email)) {
            const testId = ctx.db.normalizeId("billingFreeTests", reference);
            if (testId) {
                const test = await ctx.db.get(testId);
                return test?.userId === user._id && test.email === user.email.toLowerCase() && test.state === "completed"
                    ? "free_test" as const : null;
            }
        }
        const attemptId = ctx.db.normalizeId("billingCheckouts", reference);
        const checkout = attemptId
            ? await ctx.db.get(attemptId)
            : await ctx.db.query("billingCheckouts")
                .withIndex("by_user_checkout", q => q.eq("userId", user._id).eq("checkoutId", reference))
                .unique();
        if (checkout?.userId !== user._id || checkout.state !== "completed") return null;
        return checkout.paidTest ? "paid_test" as const : "paid" as const;
    },
});

export const getPrepaidAttempt = internalQuery({
    args: { attemptId: v.string() },
    handler: async (ctx, { attemptId }) => {
        const id = ctx.db.normalizeId("billingCheckouts", attemptId);
        return id ? ctx.db.get(id) : null;
    },
});

export const applyPrepaidPayment = internalMutation({
    args: { eventId: v.string(), eventCreatedAt: v.number(), attemptId: v.id("billingCheckouts"), checkoutId: v.string(), paymentId: v.string(), paidAt: v.number() },
    handler: async (ctx, args) => {
        if (await ctx.db.query("billingEvents").withIndex("by_event", q => q.eq("eventId", args.eventId)).unique()) return;
        const payment = await ctx.db.query("billingPayments").withIndex("by_payment", q => q.eq("paymentId", args.paymentId)).unique();
        const checkout = await ctx.db.query("billingPayments").withIndex("by_checkout", q => q.eq("checkoutId", args.checkoutId)).unique();
        if (!payment && !checkout) {
            const attempt = await ctx.db.get(args.attemptId);
            if (!attempt?.currency || (attempt.checkoutId && attempt.checkoutId !== args.checkoutId)) throw new Error("Payment reservation mismatch");
            const { paidTest, currency, frequency, amount, userId } = attempt;
            const expectedAmount = paidTest ? paidCheckoutTestAmount : prepaidPrice(frequency);
            if (amount !== expectedAmount || (!paidTest && currency !== "GHS")) {
                throw new Error("Payment reservation amount or currency mismatch");
            }
            const account = await ctx.db.query("billing").withIndex("by_user", q => q.eq("userId", attempt.userId)).unique();
            if (!account) throw new Error("Billing account missing");
            const accessUntil = paidTest
                ? args.paidAt + paidCheckoutTestAccessMs
                : prepaidExpiry(args.paidAt, frequency, account.prepaidUntil);
            await ctx.db.insert("billingPayments", { userId, paymentId: args.paymentId, checkoutId: args.checkoutId, frequency, currency, amount, paidAt: args.paidAt, accessUntil, paidTest });
            await ctx.db.patch(account._id, paidTest
                ? { paidTestUntil: Math.max(account.paidTestUntil ?? 0, accessUntil), updatedAt: Date.now() }
                : { plan: "culio", prepaidUntil: accessUntil, frequency, updatedAt: Date.now() });
            await ctx.db.patch(attempt._id, { state: "completed", checkoutId: args.checkoutId });
        }
        await ctx.db.insert("billingEvents", { eventId: args.eventId, type: "collection.succeeded", createdAt: args.eventCreatedAt, processedAt: Date.now() });
    },
});

export const finishCheckout = internalMutation({
    args: { attemptId: v.id("billingCheckouts"), state: v.union(v.literal("ready"), v.literal("failed"), v.literal("unknown")), checkoutId: v.optional(v.string()), checkoutUrl: v.optional(v.string()), expiresAt: v.optional(v.number()) },
    handler: async (ctx, { attemptId, ...data }) => {
        const current = await ctx.db.get(attemptId);
        if (!current || current.state === "completed") return;
        await ctx.db.patch(attemptId, Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)));
    },
});

export const eventKnown = internalQuery({
    args: { eventId: v.string() },
    handler: async (ctx, { eventId }) => !!(await ctx.db.query("billingEvents").withIndex("by_event", q => q.eq("eventId", eventId)).unique()),
});

export const applySubscription = internalMutation({
    args: {
        eventId: v.string(), eventType: v.string(), eventCreatedAt: v.number(),
        subscriptionId: v.string(), customerId: v.string(), frequency: v.union(v.literal("monthly"), v.literal("annual")),
        status: v.string(), currentPeriodEnd: v.number(), subscriptionCreatedAt: v.number(), cancelAtPeriodEnd: v.boolean(),
        userId: v.optional(v.string()), attemptId: v.optional(v.string()),
    },
    handler: async (ctx, args) => {
        if (await ctx.db.query("billingEvents").withIndex("by_event", q => q.eq("eventId", args.eventId)).unique()) return;
        const known = await ctx.db.query("billing").withIndex("by_subscription", q => q.eq("subscriptionId", args.subscriptionId)).unique();
        const attemptId = args.attemptId ? ctx.db.normalizeId("billingCheckouts", args.attemptId) : null;
        const attempt = attemptId ? await ctx.db.get(attemptId) : null;
        const userId = known?.userId ?? args.userId;
        // A first subscription must link to a checkout created by our authenticated server.
        if (!userId || (!known && (!attempt || attempt.paidTest || attempt.userId !== userId || attempt.frequency !== args.frequency))) throw new Error("Subscription ownership could not be confirmed");
        const current = await ctx.db.query("billing").withIndex("by_user", q => q.eq("userId", userId)).unique();
        if (!current) throw new Error("Billing account is missing");
        const sameSubscription = current.subscriptionId === args.subscriptionId;
        if (shouldApplySubscription(current, args)) {
            if (sameSubscription && current.customerId !== args.customerId) throw new Error("Subscription customer mismatch");
            await ctx.db.patch(current._id, {
                plan: "culio", status: args.status, customerId: args.customerId, subscriptionId: args.subscriptionId,
                frequency: args.frequency, currentPeriodEnd: args.currentPeriodEnd, cancelAtPeriodEnd: args.cancelAtPeriodEnd,
                subscriptionCreatedAt: args.subscriptionCreatedAt, eventCreatedAt: args.eventCreatedAt, updatedAt: Date.now(),
            });
            if (attempt) await ctx.db.patch(attempt._id, { state: "completed" });
            const paymentIssue = (status: string) => status === "past_due" || status === "unpaid";
            if (paymentIssue(args.status) && (!sameSubscription || !paymentIssue(current.status)) &&
                (current.prepaidUntil ?? 0) <= Date.now()) {
                const workspaces = await ctx.db.query("businesses").withIndex("by_owner", q => q.eq("ownerUserId", userId)).collect();
                for (const workspace of workspaces) await notify(ctx, {
                    businessId: workspace._id, to: { permission: "billing.view" }, type: "billing_issue",
                    title: "Payment issue", body: "Review your payment details to keep campaigns running.",
                    href: "/dashboard/billing", severity: "critical",
                });
            }
        }
        await ctx.db.insert("billingEvents", { eventId: args.eventId, type: args.eventType, createdAt: args.eventCreatedAt, processedAt: Date.now() });
    },
});
