import test from "node:test";
import assert from "node:assert/strict";
import { isApprovedAdmin } from "../src/lib/admin-access.ts";

const admin = { email: "owner@example.com", emailVerified: true };
test("admin access denies anonymous, unverified, and unapproved users", () => {
  assert.equal(isApprovedAdmin(null, admin.email), false);
  assert.equal(isApprovedAdmin({ ...admin, emailVerified: false }, admin.email), false);
  assert.equal(isApprovedAdmin({ email: "other@example.com", emailVerified: true }, admin.email), false);
});
test("admin access stays closed when no administrator is configured", () => {
  for (const allowlist of [undefined, "", " ", ",,"]) assert.equal(isApprovedAdmin(admin, allowlist), false);
});
test("admin access matches exact normalized addresses", () => {
  assert.equal(isApprovedAdmin(admin, " OWNER@EXAMPLE.COM, second@example.com "), true);
  for (const email of ["owner@example.com.attacker.test", "otherowner@example.com", ""]) {
    assert.equal(isApprovedAdmin({ email, emailVerified: true }, admin.email), false);
  }
});
