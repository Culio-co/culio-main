import test from "node:test";
import assert from "node:assert/strict";
import { prepaidExpiry, prepaidPrice, verifyPrepaidPayment } from "../convex/lib/prepaidBilling.ts";
import { hasPaidAccess } from "../convex/lib/billing.ts";

test("Ghana catalog uses one-time monthly and annual amounts", () => {
    assert.equal(prepaidPrice("monthly"), 299);
    assert.equal(prepaidPrice("annual"), 2868);
});

test("calendar access clamps month-end and leap-day dates", () => {
    const expiry = (date, frequency) => new Date(prepaidExpiry(Date.parse(date), frequency)).toISOString();
    assert.equal(expiry("2026-01-31T12:00:00Z", "monthly"), "2026-02-28T12:00:00.000Z");
    assert.equal(expiry("2028-01-31T12:00:00Z", "monthly"), "2028-02-29T12:00:00.000Z");
    assert.equal(expiry("2028-02-29T12:00:00Z", "annual"), "2029-02-28T12:00:00.000Z");
});

test("early renewal preserves remaining access and late renewal starts at payment", () => {
    const paid = Date.parse("2026-11-08T12:00:00Z");
    const existing = Date.parse("2026-12-08T12:00:00Z");
    assert.equal(prepaidExpiry(paid, "monthly", existing), Date.parse("2027-01-08T12:00:00Z"));
    assert.equal(prepaidExpiry(paid, "monthly", paid - 1000), existing);
});

test("only a successful matching MoMo charge validates", () => {
    const payment = { status: "succeeded", amount: "299.00", currency: "GHS", checkout_id: "chk_test", payment_method: "MOMO_GHS" };
    assert.doesNotThrow(() => verifyPrepaidPayment(payment, "chk_test", "monthly"));
    assert.doesNotThrow(() => verifyPrepaidPayment({ ...payment, amount: "2868.00" }, "chk_test", "annual"));
    for (const change of [{ status: "pending" }, { status: "failed" }, { amount: "1" }, { amount: "2868" }, { currency: "USD" }, { payment_method: "USD_CARD" }, { checkout_id: "chk_other" }]) {
        assert.throws(() => verifyPrepaidPayment({ ...payment, ...change }, "chk_test", "monthly"));
    }
});

test("prepaid access expires exactly on its deadline regardless of subscription status", () => {
    for (const status of ["inactive", "canceled", "past_due"]) {
        assert.equal(hasPaidAccess({ status, prepaidUntil: 2000 }, 1999), true);
        assert.equal(hasPaidAccess({ status, prepaidUntil: 2000 }, 2000), false);
    }
});
