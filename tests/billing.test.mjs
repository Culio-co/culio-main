import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { webhooks } from "@bachs/sdk";
import { effectivePaidAccess, hasPaidAccess, shouldApplySubscription, subscriptionSnapshot } from "../convex/lib/billing.ts";
import { developmentBillingEnabled } from "../convex/lib/developmentBilling.ts";

const products = { monthly: "prod_monthly", annual: "prod_annual" };
const subscription = {
    subscription_id: "sub_test", customer: { customer_id: "cust_test" },
    product_id: products.monthly, amount: "49.00", currency: "USD", quantity: 1,
    billing_cycle: { interval: "month", frequency: 1 }, status: "active",
    created_at: "2026-11-01T00:00:00Z", current_period_end: "2026-12-01T00:00:00Z",
    cancel_at_period_end: false, metadata: { user_id: "user_test", checkout_attempt_id: "attempt_test" },
};

test("only active, unexpired subscriptions grant access", () => {
    const now = 1000;
    assert.equal(hasPaidAccess({ status: "active", currentPeriodEnd: 1001 }, now), true);
    for (const status of ["inactive", "past_due", "unpaid", "canceled", "trialing", "unexpected"]) assert.equal(hasPaidAccess({ status, currentPeriodEnd: 2000 }, now), false);
    assert.equal(hasPaidAccess({ status: "active", currentPeriodEnd: 1000 }, now), false);
    assert.equal(hasPaidAccess({ status: "active" }, now), false);
    assert.equal(hasPaidAccess(null, now), false);
});

test("scheduled cancellation keeps access until the paid period ends", () => {
    const value = subscriptionSnapshot({ ...subscription, cancel_at_period_end: true }, products);
    assert.equal(value.cancelAtPeriodEnd, true);
    assert.equal(hasPaidAccess(value, Date.parse("2026-11-15")), true);
    assert.equal(hasPaidAccess(value, Date.parse("2026-12-01")), false);
});

test("monthly and annual catalog prices and identities are validated", () => {
    assert.equal(subscriptionSnapshot(subscription, products).frequency, "monthly");
    assert.equal(subscriptionSnapshot({ ...subscription, product_id: products.annual, amount: "468.00", billing_cycle: { interval: "year", frequency: 1 } }, products).frequency, "annual");
    for (const override of [{ product_id: "prod_other" }, { amount: "1.00" }, { currency: "NGN" }, { quantity: 2 }, { billing_cycle: { interval: "day", frequency: 1 } }, { status: "fake" }, { current_period_end: "invalid" }, { customer: {} }]) {
        assert.throws(() => subscriptionSnapshot({ ...subscription, ...override }, products));
    }
});

test("webhook signatures reject tampering, expired deliveries, and forged success payloads", () => {
    const secret = "whsec_unit_test_only";
    const timestamp = Math.floor(Date.now() / 1000);
    const body = JSON.stringify({ id: "evt_test", type: "customer.subscription.created", organization_id: "acct_test", created_at: new Date().toISOString(), data: subscription });
    const sign = time => `t=${time},v1=${createHmac("sha256", secret).update(`${time}.${body}`).digest("hex")}`;
    assert.equal(webhooks.constructEvent(body, { "x-bachs-signature-v2": sign(timestamp) }, secret).id, "evt_test");
    assert.throws(() => webhooks.constructEvent(body.replace("49.00", "1.00"), { "x-bachs-signature-v2": sign(timestamp) }, secret));
    assert.throws(() => webhooks.constructEvent(body, { "x-bachs-signature-v2": sign(timestamp - 1000) }, secret));
    assert.throws(() => webhooks.constructEvent(body, {}, secret));
    assert.throws(() => webhooks.constructEvent(body, { "x-bachs-signature-v2": sign(timestamp) }, "wrong-secret"));
});

test("old events and cancellation of an older subscription cannot undo a newer plan", () => {
    const current = { subscriptionId: "sub_new", subscriptionCreatedAt: 200, eventCreatedAt: 400 };
    assert.equal(shouldApplySubscription(current, { subscriptionId: "sub_new", subscriptionCreatedAt: 200, eventCreatedAt: 399 }), false);
    assert.equal(shouldApplySubscription(current, { subscriptionId: "sub_old", subscriptionCreatedAt: 100, eventCreatedAt: 900 }), false);
    assert.equal(shouldApplySubscription(current, { subscriptionId: "sub_new", subscriptionCreatedAt: 200, eventCreatedAt: 401 }), true);
    assert.equal(shouldApplySubscription(current, { subscriptionId: "sub_newer", subscriptionCreatedAt: 500, eventCreatedAt: 500 }), true);
});

test("manual access overrides apply only when development controls are enabled", () => {
    const unpaid = { status: "inactive", devAccessOverride: true };
    const paid = { status: "active", currentPeriodEnd: 2000, devAccessOverride: false };
    assert.equal(effectivePaidAccess(unpaid, true, 1000), true);
    assert.equal(effectivePaidAccess(unpaid, false, 1000), false);
    assert.equal(effectivePaidAccess(paid, true, 1000), false);
    assert.equal(effectivePaidAccess(paid, false, 1000), true);
});

test("production deployments cannot enable the manual billing switch", () => {
    const env = { BILLING_DEV_CONTROLS: "true", BACHS_ENVIRONMENT: "sandbox", CONVEX_CLOUD_URL: "https://tremendous-corgi-22.eu-west-1.convex.cloud" };
    assert.equal(developmentBillingEnabled(env), true);
    assert.equal(developmentBillingEnabled({ ...env, CONVEX_CLOUD_URL: "https://useful-elk-304.convex.cloud" }), false);
    assert.equal(developmentBillingEnabled({ ...env, BACHS_ENVIRONMENT: "production" }), false);
    assert.equal(developmentBillingEnabled({ ...env, BILLING_DEV_CONTROLS: "false" }), false);
});
