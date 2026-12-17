import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery, mutation, query, type QueryCtx } from "./_generated/server";
import { notify } from "./notifications/lib";
import { authComponent } from "./auth";
import { queueBillingAlert } from "./signupAlerts";
import { coreBillingPeriod, effectivePaidAccess, hasPaidAccess, shouldApplySubscription, type BillingSummary } from "./lib/billing";
import { developmentBillingEnabled } from "./lib/developmentBilling";
import { offeredTier, type TierProduct } from "./lib/tierPricing";
import { corePrices, coreTermTotal, regionalPricing } from "./lib/regionalPricing";
import { prepaidExpiry } from "./lib/prepaidBilling";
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
        plan: hasAccess && row?.plan && row.plan !== "free" ? row.plan : hasAccess ? "culio" : "free",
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
    args: { userId: v.string(), frequency: coreBillingPeriod, currency: v.union(v.literal("USD"), v.literal("GHS")), successUrl: v.optional(v.string()), paidTest: v.optional(v.literal(true)), tier: v.optional(v.union(v.literal("starter"), v.literal("pro"))) },
    handler: async (ctx, { userId, frequency, currency, successUrl, paidTest, tier }) => {
        const account = await ctx.db.query("billing").withIndex("by_user", q => q.eq("userId", userId)).unique();
        // Recovery, cancellation, and cadence changes belong in the portal, not a second subscription.
        if (!paidTest && account?.subscriptionId && ["active", "past_due", "unpaid", "trialing"].includes(account.status)) return { portal: true as const, customerId: account.customerId };
        const findLatest = (planCurrency: "USD" | "GHS" | undefined) => ctx.db
            .query("billingCheckouts")
            .withIndex("by_plan", q => q.eq("userId", userId).eq("frequency", frequency).eq("currency", planCurrency).eq("paidTest", paidTest))
            .filter(q => q.eq(q.field("tier"), undefined))
            .order("desc")
            .first();
        const product = tier && frequency !== "five-year" && !paidTest && currency === "USD" ? offeredTier(process.env, tier, frequency) : undefined;
        if (tier && !product) throw new ConvexError("This tier is unavailable for checkout.");
        const now = Date.now();
        // Serialize tier changes against any other outstanding paid checkout for this account.
        if (!paidTest) {
            const conflicting = await ctx.db.query("billingCheckouts")
                .withIndex("by_user_expiry", q => q.eq("userId", userId).gt("expiresAt", now))
                .filter(q => q.and(q.neq(q.field("paidTest"), true), q.neq(q.field("state"), "failed"), q.neq(q.field("state"), "completed"),
                    tier ? q.or(q.neq(q.field("tier"), tier), q.neq(q.field("frequency"), frequency)) : q.neq(q.field("tier"), undefined)))
                .first();
            if (conflicting) throw new ConvexError("Finish your existing checkout or wait for it to expire before changing plans.");
        }
        // Checkouts created before regional pricing were USD and did not store a currency.
        const previous = tier ? await ctx.db.query("billingCheckouts").withIndex("by_checkout_tier",
            q => q.eq("userId", userId).eq("tier", tier).eq("frequency", frequency)).order("desc").first()
            : await findLatest(currency) ?? (!paidTest && currency === "USD" ? await findLatest(undefined) : null);
        if (previous && previous.expiresAt > now && previous.state !== "failed" && previous.state !== "completed") {
            if (previous.state === "creating" && now - previous.createdAt < 30_000) throw new ConvexError("Checkout is being prepared. Please try again in a moment.");
            return { portal: false as const, attempt: previous, customerId: account?.customerId };
        }
        if (!account) await ctx.db.insert("billing", { userId, plan: "free", status: "inactive", cancelAtPeriodEnd: false, eventCreatedAt: 0, updatedAt: now });
        const amount = product?.amount ?? (paidTest ? paidCheckoutTestAmount : coreTermTotal(corePrices[currency], frequency));
        const id = await ctx.db.insert("billingCheckouts", { userId, frequency, currency, amount, paidTest, tier, productId: product?.productId, state: "creating", expiresAt: now + 3_600_000, createdAt: now });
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
            if (!attempt?.currency || attempt.tier || (attempt.checkoutId && attempt.checkoutId !== args.checkoutId)) throw new Error("Payment reservation mismatch");
            const { paidTest, currency, frequency, amount, userId } = attempt;
            const expectedAmount = paidTest ? paidCheckoutTestAmount : coreTermTotal(corePrices[currency], frequency);
            if (amount !== expectedAmount || (!paidTest && currency !== "GHS" && frequency !== "five-year")) {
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
            if (!paidTest && !hasPaidAccess(account, args.paidAt)) {
                await queueBillingAlert(ctx, userId, `Paid plan started (prepaid, ${frequency}, ${currency}).`);
            }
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

export const tierSnapshot = internalQuery({
    args: { subscriptionId: v.string(), productId: v.string(), attemptId: v.optional(v.string()) },
    handler: async (ctx, { subscriptionId, productId, attemptId }): Promise<TierProduct | null> => {
        const account = await ctx.db.query("billing").withIndex("by_subscription", q => q.eq("subscriptionId", subscriptionId)).unique();
        if (account && (account.plan === "starter" || account.plan === "pro") && account.tierProductId === productId &&
            account.tierAmount !== undefined && account.frequency && account.frequency !== "five-year") {
            return { tier: account.plan, productId, amount: account.tierAmount, frequency: account.frequency };
        }
        const id = attemptId ? ctx.db.normalizeId("billingCheckouts", attemptId) : null;
        const attempt = id ? await ctx.db.get(id) : null;
        return attempt?.tier && attempt.frequency !== "five-year" && (!account || attempt.userId === account.userId) && attempt.productId === productId && attempt.amount !== undefined
            ? { tier: attempt.tier, productId, amount: attempt.amount, frequency: attempt.frequency }
            : null;
    },
});

export const applySubscription = internalMutation({
    args: {
        eventId: v.string(), eventType: v.string(), eventCreatedAt: v.number(), confirmedInvoicePayment: v.optional(v.literal(true)),
        subscriptionId: v.string(), customerId: v.string(), frequency: v.union(v.literal("monthly"), v.literal("annual")),
        status: v.string(), currentPeriodEnd: v.number(), subscriptionCreatedAt: v.number(), cancelAtPeriodEnd: v.boolean(),
        userId: v.optional(v.string()), attemptId: v.optional(v.string()),
        tier: v.optional(v.union(v.literal("starter"), v.literal("pro"))), productId: v.optional(v.string()), amount: v.optional(v.number()),
    },
    handler: async (ctx, args) => {
        if (await ctx.db.query("billingEvents").withIndex("by_event", q => q.eq("eventId", args.eventId)).unique()) return;
        const known = await ctx.db.query("billing").withIndex("by_subscription", q => q.eq("subscriptionId", args.subscriptionId)).unique();
        const attemptId = args.attemptId ? ctx.db.normalizeId("billingCheckouts", args.attemptId) : null;
        const attempt = attemptId ? await ctx.db.get(attemptId) : null;
        const userId = known?.userId ?? args.userId;
        // A first subscription must link to a checkout created by our authenticated server.
        const matchesAttempt = attempt && !attempt.paidTest && attempt.userId === userId &&
            attempt.frequency === args.frequency && attempt.tier === args.tier &&
            (args.tier ? attempt.currency === "USD" && attempt.productId === args.productId && attempt.amount === args.amount :
                attempt.currency !== "GHS");
        if (!userId || (!known && !matchesAttempt)) throw new Error("Subscription ownership could not be confirmed");
        const current = await ctx.db.query("billing").withIndex("by_user", q => q.eq("userId", userId)).unique();
        if (!current) throw new Error("Billing account is missing");
        const sameSubscription = current.subscriptionId === args.subscriptionId;
        const applySnapshot = shouldApplySubscription(current, args);
        const firstPaymentPending = sameSubscription
            ? current.firstPaymentPending ?? current.status === "trialing"
            : true;
        const firstPayment = firstPaymentPending && args.eventType === "invoice.paid" && args.confirmedInvoicePayment &&
            args.status === "active" && (applySnapshot || (sameSubscription && current.status === "active"));

        if (applySnapshot) {
            if (sameSubscription && current.customerId !== args.customerId) throw new Error("Subscription customer mismatch");
            await ctx.db.patch(current._id, {
                plan: args.tier ?? "culio", tierProductId: args.productId, tierAmount: args.amount,
                status: args.status, customerId: args.customerId, subscriptionId: args.subscriptionId,
                frequency: args.frequency, currentPeriodEnd: args.currentPeriodEnd, cancelAtPeriodEnd: args.cancelAtPeriodEnd,
                firstPaymentPending: firstPayment ? false : firstPaymentPending,
                subscriptionCreatedAt: args.subscriptionCreatedAt, eventCreatedAt: args.eventCreatedAt, updatedAt: Date.now(),
            });
            if (matchesAttempt) await ctx.db.patch(attempt._id, { state: "completed" });
            const wasPaid = sameSubscription && !firstPaymentPending &&
                ["active", "past_due", "unpaid"].includes(current.status);
            if (wasPaid && !current.cancelAtPeriodEnd && (args.cancelAtPeriodEnd || args.status === "canceled")) {
                const accessEnds = args.status !== "canceled" && args.currentPeriodEnd > Date.now()
                    ? ` Access ends ${new Date(args.currentPeriodEnd).toISOString().slice(0, 10)} UTC.`
                    : "";
                await queueBillingAlert(ctx, userId, `Paid plan canceled.${accessEnds}`);
            }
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
        if (firstPayment) {
            if (!applySnapshot) await ctx.db.patch(current._id, { firstPaymentPending: false });
            await queueBillingAlert(ctx, userId, `Paid plan started (${args.tier ?? "Culio"}, ${args.frequency}, USD).`);
        }
        await ctx.db.insert("billingEvents", { eventId: args.eventId, type: args.eventType, createdAt: args.eventCreatedAt, processedAt: Date.now() });
    },
});
