import test from "node:test";
import assert from "node:assert/strict";
import { prepaidExpiry, verifyPrepaidPayment } from "../convex/lib/prepaidBilling.ts";
import { corePrices, coreTermTotal } from "../convex/lib/regionalPricing.ts";
import { hasPaidAccess } from "../convex/lib/billing.ts";
import { paidCheckoutTestAllowed, verifyPaidCheckoutTest } from "../convex/lib/paidCheckoutTest.ts";

test("Core totals use the selected currency and term", () => {
    assert.equal(coreTermTotal(corePrices.GHS, "monthly"), 299);
    assert.equal(coreTermTotal(corePrices.GHS, "annual"), 2868);
    assert.equal(coreTermTotal(corePrices.GHS, "five-year"), 8970);
    assert.equal(coreTermTotal(corePrices.USD, "five-year"), 1470);
});

test("calendar access clamps month-end and leap-day dates", () => {
    const expiry = (date, frequency) => new Date(prepaidExpiry(Date.parse(date), frequency)).toISOString();
    assert.equal(expiry("2026-01-31T12:00:00Z", "monthly"), "2026-02-28T12:00:00.000Z");
    assert.equal(expiry("2028-01-31T12:00:00Z", "monthly"), "2028-02-29T12:00:00.000Z");
    assert.equal(expiry("2028-02-29T12:00:00Z", "annual"), "2029-02-28T12:00:00.000Z");
    assert.equal(expiry("2028-02-29T12:00:00Z", "five-year"), "2033-02-28T12:00:00.000Z");
});

test("early renewal preserves remaining access and late renewal starts at payment", () => {
    const paid = Date.parse("2026-11-08T12:00:00Z");
    const existing = Date.parse("2026-12-08T12:00:00Z");
    assert.equal(prepaidExpiry(paid, "monthly", existing), Date.parse("2027-01-08T12:00:00Z"));
    assert.equal(prepaidExpiry(paid, "monthly", paid - 1000), existing);
});

test("only a successful matching MoMo charge validates", () => {
    const payment = { status: "succeeded", amount: "299.00", currency: "GHS", checkout_id: "chk_test", payment_method: "MOMO_GHS" };
    assert.doesNotThrow(() => verifyPrepaidPayment(payment, "chk_test", "GHS", 299));
    assert.doesNotThrow(() => verifyPrepaidPayment({ ...payment, amount: "2868.00" }, "chk_test", "GHS", 2868));
    for (const change of [{ status: "pending" }, { status: "failed" }, { amount: "1" }, { amount: "2868" }, { currency: "USD" }, { payment_method: "USD_CARD" }, { checkout_id: "chk_other" }]) {
        assert.throws(() => verifyPrepaidPayment({ ...payment, ...change }, "chk_test", "GHS", 299));
    }
});

test("prepaid access expires exactly on its deadline regardless of subscription status", () => {
    for (const status of ["inactive", "canceled", "past_due"]) {
        assert.equal(hasPaidAccess({ status, prepaidUntil: 2000 }, 1999), true);
        assert.equal(hasPaidAccess({ status, prepaidUntil: 2000 }, 2000), false);
    }
});

test("live payment test pricing is restricted to the configured exact emails", t => {
    const keys = ["BACHS_ENVIRONMENT", "BACHS_PAID_TEST_EMAILS"];
    const saved = keys.map(key => process.env[key]);
    t.after(() => keys.forEach((key, index) => {
        if (saved[index] === undefined) delete process.env[key];
        else process.env[key] = saved[index];
    }));
    process.env.BACHS_ENVIRONMENT = "production";
    process.env.BACHS_PAID_TEST_EMAILS = " Tester@example.com ";
    assert.equal(paidCheckoutTestAllowed("tester@example.com"), true);
    assert.equal(paidCheckoutTestAllowed("tester+alias@example.com"), false);
    assert.equal(paidCheckoutTestAllowed("other@example.com"), false);
    delete process.env.BACHS_PAID_TEST_EMAILS;
    assert.equal(paidCheckoutTestAllowed("tester@example.com"), false);
    process.env.BACHS_PAID_TEST_EMAILS = "tester@example.com";
    process.env.BACHS_ENVIRONMENT = "sandbox";
    assert.equal(paidCheckoutTestAllowed("tester@example.com"), false);
});

test("live payment tests require a successful one-unit charge on the reserved payment method", () => {
    for (const [currency, payment_method] of [["USD", "USD_CARD"], ["GHS", "MOMO_GHS"]]) {
        const payment = { status: "succeeded", amount: "1.00", currency, payment_method, checkout_id: "chk_test" };
        assert.doesNotThrow(() => verifyPaidCheckoutTest(payment, "chk_test", currency));
        for (const change of [{ status: "requires_action" }, { amount: "0" }, { amount: "49" }, { currency: "NGN" }, { payment_method: "CRYPTO" }, { checkout_id: "chk_other" }]) {
            assert.throws(() => verifyPaidCheckoutTest({ ...payment, ...change }, "chk_test", currency));
        }
    }
});
