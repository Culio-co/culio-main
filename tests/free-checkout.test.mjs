import assert from "node:assert/strict";
import test from "node:test";
import { freeCheckoutAllowed, isCompletedFreeCheckout } from "../convex/lib/freeCheckout.ts";

test("free checkout allowlist matches exact addresses with normalized casing", () => {
    const allowlist = " First@example.com,second@example.com ";
    assert.equal(freeCheckoutAllowed("FIRST@example.com", allowlist), true);
    assert.equal(freeCheckoutAllowed("second@example.com", allowlist), true);
    assert.equal(freeCheckoutAllowed("elsewhere@second@example.com", allowlist), false);
    assert.equal(freeCheckoutAllowed("first+tag@example.com", allowlist), false);
    assert.equal(freeCheckoutAllowed("first@example.com", ""), false);
});

test("test access requires a completed zero-total checkout in the reserved currency", () => {
    const checkout = { checkout_id: "chk_expected", currency: "GHS", amount: "0.00", status: "completed", charge: null, recurring: null };
    const expected = { checkoutId: "chk_expected", currency: "GHS" };
    assert.equal(isCompletedFreeCheckout(checkout, expected), true);
    for (const change of [
        { checkout_id: "chk_other" }, { currency: "USD" }, { amount: undefined }, { amount: "" },
        { amount: "299.00" }, { status: "open" }, { charge: {} }, { recurring: {} },
    ]) assert.equal(isCompletedFreeCheckout({ ...checkout, ...change }, expected), false);
});
