"use node";

import { Bachs, BachsApiError, BachsWebhookError, webhooks } from "@bachs/sdk";
import { ConvexError, v } from "convex/values";
import { action, internalAction } from "./_generated/server";
import { api, internal } from "./_generated/api";
import { coreBillingPeriod, record, subscriptionSnapshot, timestamp } from "./lib/billing";
import { matchesTierProduct, offeredTier, tierProducts } from "./lib/tierPricing";
import { corePrices, coreTermTotal } from "./lib/regionalPricing";
import { verifyPrepaidPayment } from "./lib/prepaidBilling";
import { isLoopbackSite } from "./lib/checkoutReturn";
import { freeCheckoutAllowed, isCompletedFreeCheckout } from "./lib/freeCheckout";
import { paidCheckoutTestAmount, verifyPaidCheckoutTest } from "./lib/paidCheckoutTest";

function bachsClient() {
    const apiKey = process.env.BACHS_API_KEY;
    const environment = process.env.BACHS_ENVIRONMENT;
    if (!apiKey || (environment !== "sandbox" && environment !== "production")) throw new Error("Billing is not configured");
    // Explicit mode stops a dev key or product catalog from silently being used for live billing.
    return new Bachs({ apiKey, environment, timeoutMs: 5000 });
}

function subscriptionProducts() {
    const monthly = process.env.BACHS_CULIO_MONTHLY;
    const annual = process.env.BACHS_CULIO_ANNUAL;
    if (!monthly || !annual) throw new Error("USD subscriptions are not configured");
    return { monthly, annual };
}

function checkoutDestinations(environment: "sandbox" | "production") {
    const site = new URL(process.env.SITE_URL!);
    if (!isLoopbackSite(site)) {
        return { successUrl: new URL("/billing/return", site).href, cancelUrl: new URL("/activate", site).href };
    }
    return { successUrl: environment === "sandbox" ? new URL("/bachs/return", process.env.CONVEX_SITE_URL).href : undefined };
}

export const createCheckout = action({
    args: { frequency: coreBillingPeriod, currency: v.optional(v.union(v.literal("USD"), v.literal("GHS"))), paidTest: v.optional(v.boolean()), businessId: v.optional(v.id("businesses")), tier: v.optional(v.union(v.literal("starter"), v.literal("pro"))) },
    handler: async (ctx, args): Promise<{ url: string; kind: "checkout" | "portal" }> => {
        const user = await ctx.runQuery(api.auth.getCurrentUser, {});
        if (!user.emailVerified) throw new ConvexError("Verify your email before subscribing.");
        if (args.tier && !args.businessId) throw new ConvexError("Choose a workspace before subscribing.");
        if (args.businessId) await ctx.runQuery(internal.plans.queries.portalOwner, { businessId: args.businessId });
        if (!process.env.BACHS_WEBHOOK_SECRET) throw new ConvexError("Payments are being configured. Please try again shortly.");
        const client = bachsClient();
        const pricing = await ctx.runQuery(api.billing.getPricing, {});
        const paidTest = pricing.paidTest;
        const offer = args.tier && args.frequency !== "five-year" && !paidTest && pricing.currency === "USD" ? offeredTier(process.env, args.tier, args.frequency) : undefined;
        if (args.tier && !offer) throw new ConvexError("This tier is unavailable for checkout.");
        if (paidTest !== Boolean(args.paidTest)) throw new ConvexError("Checkout pricing has changed. Refresh this page and try again.");
        const frequency = paidTest ? "monthly" : args.frequency;
        const account = await ctx.runQuery(internal.billing.getAccount, { userId: user._id });
        if (!paidTest && account?.customerId && account.subscriptionId && ["active", "past_due", "unpaid", "trialing"].includes(account.status)) {
            const portal = await client.customerPortal.createSession(account.customerId);
            return { url: portal.url, kind: "portal" };
        }
        if (pricing.issue) throw new ConvexError(pricing.issue);
        if (offer && !matchesTierProduct(await client.products.get(offer.productId), offer))
            throw new ConvexError("This tier’s checkout price could not be verified. Please contact support.");
        const currency = args.currency ?? pricing.currency;
        if (currency === "GHS" && pricing.region !== "ghana") throw new ConvexError("MoMo is available for businesses in Ghana. Select USD for card checkout.");
        const prepaid = currency === "GHS" || frequency === "five-year";
        const legacyProductId = prepaid || paidTest || args.tier ? undefined : subscriptionProducts()[frequency];
        if (legacyProductId && args.currency && frequency !== "five-year") {
            const amount = coreTermTotal(corePrices.USD, frequency);
            if (!matchesTierProduct(await client.products.get(legacyProductId), { productId: legacyProductId, frequency, amount })) {
                throw new ConvexError("The checkout price has changed. Please contact support before subscribing.");
            }
        }
        const paymentMethod = currency === "GHS" ? "MOMO_GHS" : "USD_CARD";
        const { successUrl, cancelUrl } = checkoutDestinations(client.environment);
        const reservation = await ctx.runMutation(internal.billing.reserveCheckout, { userId: user._id, frequency, currency, successUrl, paidTest: paidTest ? true : undefined, tier: args.tier });
        if (reservation.portal) {
            if (!reservation.customerId) throw new ConvexError("Please contact support to manage this subscription.");
            const portal = await client.customerPortal.createSession(reservation.customerId);
            return { url: portal.url, kind: "portal" };
        }
        const attempt = reservation.attempt;
        if (offer && (attempt.productId !== offer.productId || attempt.amount !== offer.amount))
            throw new ConvexError("Pricing changed during an existing checkout. Wait for it to expire before trying again.");
        if (attempt.checkoutUrl && attempt.state === "ready") return { url: attempt.checkoutUrl, kind: "checkout" };
        // Keep the original parameters when retrying an existing reservation.
        const checkoutSuccessUrl = attempt.successUrl ?? (cancelUrl ? successUrl : undefined);
        try {
            const checkout = await client.checkoutSessions.create({
                ...(prepaid || paidTest ? {
                    pricing: { currency, price_type: "fixed" as const, amount: (paidTest ? paidCheckoutTestAmount : coreTermTotal(corePrices[currency], frequency)).toFixed(2) },
                } : {
                    product_cart: [{ product_id: (attempt.productId ?? legacyProductId)!, quantity: 1 }],
                }),
                billing_currency: currency, payment_method_types: [paymentMethod],
                customer: reservation.customerId ? { customer_id: reservation.customerId } : { email: user.email, name: user.name || user.email },
                expires_in_minutes: 60,
                metadata: { user_id: user._id, checkout_attempt_id: attempt._id, culio_kind: paidTest ? "paid_test" : prepaid ? "prepaid" : "subscription" },
                ...(checkoutSuccessUrl ? { success_url: checkoutSuccessUrl } : {}),
                ...(cancelUrl ? { cancel_url: cancelUrl } : {}),
            }, { idempotencyKey: `culio-checkout-${attempt._id}` });
            await ctx.runMutation(internal.billing.finishCheckout, { attemptId: attempt._id, state: "ready", checkoutId: checkout.checkout_id, checkoutUrl: checkout.checkout_url, expiresAt: timestamp(checkout.expires_at) });
            return { url: checkout.checkout_url, kind: "checkout" };
        } catch (error) {
            // A lost response may still have created checkout. Preserve its idempotency key.
            const definiteFailure = error instanceof BachsApiError && error.statusCode >= 400 && error.statusCode < 500;
            await ctx.runMutation(internal.billing.finishCheckout, { attemptId: attempt._id, state: definiteFailure ? "failed" : "unknown" });
            throw new ConvexError("We couldn’t open checkout. Please try again. You can safely retry this request.");
        }
    },
});

export const createFreeTestCheckout = action({
    args: {},
    handler: async (ctx): Promise<{ url: string }> => {
        const user = await ctx.runQuery(api.auth.getCurrentUser, {});
        if (!user.emailVerified || !freeCheckoutAllowed(user.email)) {
            throw new ConvexError("Free checkout is unavailable for this account.");
        }
        if (!process.env.BACHS_WEBHOOK_SECRET) throw new ConvexError("Payments are being configured. Please try again shortly.");
        const client = bachsClient();
        const { successUrl } = checkoutDestinations(client.environment);
        if (!successUrl) throw new ConvexError("A public return URL is required for free checkout.");
        const { currency } = await ctx.runQuery(api.billing.getPricing, {});
        const attempt = await ctx.runMutation(internal.freeCheckout.reserve, { userId: user._id, email: user.email, currency, successUrl });
        if (attempt.checkoutUrl && attempt.state === "ready") return { url: attempt.checkoutUrl };
        try {
            const checkout = await client.checkoutSessions.create({
                pricing: { currency: attempt.currency, price_type: "free" },
                billing_currency: attempt.currency,
                customer: { email: attempt.email, name: attempt.email },
                success_url: attempt.successUrl,
                expires_in_minutes: 30,
                metadata: { culio_kind: "free_test", user_id: attempt.userId, checkout_attempt_id: attempt._id },
            }, { idempotencyKey: `culio-free-test-${attempt._id}` });
            await ctx.runMutation(internal.freeCheckout.finish, {
                id: attempt._id, state: "ready", checkoutId: checkout.checkout_id,
                checkoutUrl: checkout.checkout_url, expiresAt: timestamp(checkout.expires_at),
            });
            return { url: checkout.checkout_url };
        } catch (error) {
            const definiteFailure = error instanceof BachsApiError && error.statusCode >= 400 && error.statusCode < 500;
            await ctx.runMutation(internal.freeCheckout.finish, { id: attempt._id, state: definiteFailure ? "failed" : "unknown" });
            throw new ConvexError("We couldn’t open the free checkout. Please try again.");
        }
    },
});

export const openPortal = action({
    args: { businessId: v.optional(v.id("businesses")) },
    handler: async (ctx, { businessId }): Promise<string> => {
        const user = await ctx.runQuery(api.auth.getCurrentUser, {});
        if (!user.emailVerified) throw new ConvexError("Verify your email first.");
        const userId: string = businessId ? await ctx.runQuery(internal.plans.queries.portalOwner, { businessId }) : user._id;
        const account = await ctx.runQuery(internal.billing.getAccount, { userId });
        if (!account?.customerId) throw new ConvexError("There is no billing account to manage yet.");
        const session = await bachsClient().customerPortal.createSession(account.customerId);
        return session.url;
    },
});

export const processWebhook = internalAction({
    args: { body: v.string(), headers: v.record(v.string(), v.string()) },
    handler: async (ctx, { body, headers }): Promise<{ status: number }> => {
        const secret = process.env.BACHS_WEBHOOK_SECRET;
        if (!secret) return { status: 503 };
        let event;
        try { event = webhooks.constructEvent(body, headers, secret); }
        catch (error) { if (error instanceof BachsWebhookError) return { status: 400 }; throw error; }
        const subscriptionEvent = ["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type);
        const invoiceEvent = ["invoice.paid", "invoice.payment_failed"].includes(event.type);
        const prepaidEvent = event.type === "collection.succeeded";
        const data = record(event.data);
        if (event.type === "checkout.completed") {
            const checkoutId = data.checkout_id ?? data.id;
            if (!process.env.BACHS_FREE_TEST_EMAILS || typeof checkoutId !== "string") return { status: 200 };
            const checkout = await bachsClient().checkoutSessions.get(checkoutId);
            const metadata = record(checkout.metadata);
            if (metadata.culio_kind !== "free_test" || typeof metadata.checkout_attempt_id !== "string") return { status: 200 };
            const attempt = await ctx.runQuery(internal.freeCheckout.getAttempt, { reference: metadata.checkout_attempt_id });
            if (!attempt || !freeCheckoutAllowed(attempt.email) || metadata.user_id !== attempt.userId) return { status: 200 };
            if (!attempt.checkoutId || !isCompletedFreeCheckout(checkout, { checkoutId: attempt.checkoutId, currency: attempt.currency })) {
                throw new Error("Free checkout completion did not match its reservation");
            }
            await ctx.runMutation(internal.freeCheckout.complete, {
                id: attempt._id, checkoutId, userId: attempt.userId, currency: attempt.currency,
                completedAt: timestamp(checkout.completed_at ?? event.created_at),
            });
            return { status: 200 };
        }
        if (!subscriptionEvent && !invoiceEvent && !prepaidEvent) return { status: 200 };
        if (await ctx.runQuery(internal.billing.eventKnown, { eventId: event.id })) return { status: 200 };
        const client = bachsClient();
        if (prepaidEvent) {
            if (typeof data.checkout_id !== "string" || typeof data.charge_id !== "string") return { status: 200 };
            const checkout = await client.checkoutSessions.get(data.checkout_id);
            const metadata = record(checkout.metadata);
            const paidTest = metadata.culio_kind === "paid_test";
            if (!paidTest && metadata.culio_kind !== "prepaid" && metadata.culio_kind !== "ghana_prepaid") return { status: 200 };
            if (typeof metadata.checkout_attempt_id !== "string") throw new Error("Missing payment reservation");
            const attempt = await ctx.runQuery(internal.billing.getPrepaidAttempt, { attemptId: metadata.checkout_attempt_id });
            if (!attempt?.currency || Boolean(attempt.paidTest) !== paidTest || attempt.userId !== metadata.user_id
                || (attempt.checkoutId && attempt.checkoutId !== data.checkout_id)) throw new Error("Payment ownership mismatch");
            const payment = await client.payments.get(data.charge_id);
            if (paidTest) verifyPaidCheckoutTest(payment, data.checkout_id, attempt.currency);
            else verifyPrepaidPayment(payment, data.checkout_id, attempt.currency, coreTermTotal(corePrices[attempt.currency], attempt.frequency));
            await ctx.runMutation(internal.billing.applyPrepaidPayment, {
                eventId: event.id, eventCreatedAt: timestamp(event.created_at), attemptId: attempt._id,
                checkoutId: data.checkout_id, paymentId: payment.payment_id,
                paidAt: timestamp(payment.completed_at ?? payment.updated_at),
            });
            return { status: 200 };
        }
        let sub: unknown = data;
        if (invoiceEvent) {
            const id = data.subscription_id ?? record(data.subscription).subscription_id;
            if (typeof id !== "string") return { status: 200 }; // Non-subscription invoices do not grant access.
            sub = await client.subscriptions.get(id);
        }
        const details = record(sub);
        const subscriptionId = details.id ?? details.subscription_id;
        const productId = details.product_id ?? record(details.product).id;
        const metadata = record(details.metadata);
        const saved = typeof subscriptionId === "string" && typeof productId === "string"
            ? await ctx.runQuery(internal.billing.tierSnapshot, {
                subscriptionId, productId,
                attemptId: typeof metadata.checkout_attempt_id === "string" ? metadata.checkout_attempt_id : undefined,
            }) : null;
        const tiers = tierProducts(process.env);
        const snapshot = subscriptionSnapshot(sub, { monthly: process.env.BACHS_CULIO_MONTHLY, annual: process.env.BACHS_CULIO_ANNUAL },
            saved ? [saved, ...tiers.filter(product => product.productId !== saved.productId)] : tiers);
        const amountPaid = Number(data.amount_paid);
        await ctx.runMutation(internal.billing.applySubscription, {
            ...snapshot, eventId: event.id, eventType: event.type, eventCreatedAt: timestamp(event.created_at),
            confirmedInvoicePayment: event.type === "invoice.paid" && Number.isFinite(amountPaid) && amountPaid > 0
                ? true : undefined,
        });
        return { status: 200 };
    },
});
