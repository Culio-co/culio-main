import test from "node:test";
import assert from "node:assert/strict";
import { confirmationMatches, customerPlan, deletionBlock } from "../convex/lib/customerAdmin.ts";

const customer = { id: "customer", email: "customer@example.com" };
test("self-deletion and deletion of other approved administrators are blocked", () => {
  assert.ok(deletionBlock(customer, "customer", false, null, false));
  assert.ok(deletionBlock(customer, "admin", true, null, false));
  assert.equal(deletionBlock(customer, "admin", false, null, false), null);
});
test("recurring subscriptions must be canceled before deletion", () => {
  for (const status of ["active", "trialing", "past_due", "unpaid", "unexpected"]) {
    assert.ok(deletionBlock(customer, "admin", false, { subscriptionId: "sub", status }, false));
  }
  assert.equal(deletionBlock(customer, "admin", false, { subscriptionId: "sub", status: "canceled" }, false), null);
  assert.equal(deletionBlock(customer, "admin", false, { status: "active" }, false), null);
});
test("open checkout prevents deletion even without a subscription", () => {
  assert.ok(deletionBlock(customer, "admin", false, null, true));
});
test("deletion requires an exact normalized email, not a partial match", () => {
  assert.equal(confirmationMatches(customer.email, " CUSTOMER@EXAMPLE.COM "), true);
  for (const confirmation of ["", "customer", "other@example.com", "customer@example.com.evil.test"]) {
    assert.equal(confirmationMatches(customer.email, confirmation), false);
  }
  assert.equal(confirmationMatches("", ""), false);
});
test("displayed plans reflect effective access instead of stale stored plans", () => {
  assert.equal(customerPlan(false, "enterprise"), "free");
  assert.equal(customerPlan(false, "culio"), "free");
  assert.equal(customerPlan(true, "enterprise"), "enterprise");
  assert.equal(customerPlan(true, "culio"), "culio");
  assert.equal(customerPlan(true, undefined), "culio");
});
