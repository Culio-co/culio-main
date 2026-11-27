import { createHmac } from "node:crypto";
import { expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { matchesTierProduct, tierProducts } from "../convex/lib/tierPricing";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex } from "./helpers/workspace";

test("only unambiguous catalog entries with matching provider pricing are sold", () => {
  const env = {
    BACHS_STARTER_MONTHLY: "prod_start", BACHS_STARTER_MONTHLY_PRICE: "19.50",
    BACHS_PRO_MONTHLY: "prod_collision", BACHS_PRO_MONTHLY_PRICE: "89",
    BACHS_CULIO_MONTHLY: "prod_collision", BACHS_PRO_ANNUAL: "prod_missing_price",
    BACHS_STARTER_ANNUAL: "prod_invalid", BACHS_STARTER_ANNUAL_PRICE: "12.001",
  };
  const catalog = tierProducts(env);
  expect(catalog).toEqual([{ tier: "starter", frequency: "monthly", productId: "prod_start", amount: 19.5 }]);
  const provider = { id: "prod_start", price: { currency: "USD", price_type: "fixed", amount: "19.50" },
    billing_cycle: { interval: "month", frequency: 1 } };
  expect(matchesTierProduct(provider, catalog[0])).toBe(true);
  expect(matchesTierProduct({ ...provider, price: { ...provider.price, amount: "25" } }, catalog[0])).toBe(false);
  expect(matchesTierProduct({ ...provider, billing_cycle: { interval: "year", frequency: 1 } }, catalog[0])).toBe(false);
});

test("tier checkout is scoped and a signed subscription must match its server reservation", async () => {
  vi.stubEnv("BACHS_ENVIRONMENT", "sandbox");
  vi.stubEnv("BACHS_API_KEY", "sk_sandbox_tier_test");
  vi.stubEnv("BACHS_WEBHOOK_SECRET", "whsec_tier_test");
  vi.stubEnv("BACHS_CULIO_MONTHLY", "prod_growth_monthly");
  vi.stubEnv("BACHS_CULIO_ANNUAL", "prod_growth_annual");
  vi.stubEnv("BACHS_STARTER_MONTHLY", "prod_starter_monthly");
  vi.stubEnv("BACHS_STARTER_MONTHLY_PRICE", "19.50");
  try {
    const t = setupConvex();
    const owner = await createUser(t, "tier-owner@example.invalid");
    const admin = await createUser(t, "tier-admin@example.invalid");
    const other = await createUser(t, "tier-outsider@example.invalid");
    const { businessId } = await createWorkspace(t, owner);
    await addMember(t, businessId, admin, "admin");
    await owner.as.mutation(api.onboarding.saveBusiness, { businessName: "Pricing test", branches: 1, country: "US", city: "Washington" });
    await owner.as.mutation(api.onboarding.saveContact, { phone: "+12025550105" });
    const args = { businessId };
    const checkout = { ...args, frequency: "monthly" as const, tier: "starter" as const };
    await expectAppError(other.as.query(api.plans.queries.catalog, args), "NOT_FOUND");
    await expectAppError(admin.as.action(api.bachs.createCheckout, checkout), "FORBIDDEN");
    await expect(owner.as.action(api.bachs.createCheckout, { ...checkout, tier: "pro" })).rejects.toThrow("unavailable");
    const catalog = await owner.as.query(api.plans.queries.catalog, args);
    expect(catalog.plans).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: "growth", monthly: 49, annual: 468, canStartMonthly: true }),
      expect.objectContaining({ key: "starter", monthly: 19.5, annual: null, canStartMonthly: true, canStartAnnual: false }),
      expect.objectContaining({ key: "pro", monthly: null, canStartMonthly: false }),
    ]));
    expect((await admin.as.query(api.plans.queries.catalog, args)).plans.every(plan => !plan.canStartMonthly)).toBe(true);
    const booking = { userId: owner.id, frequency: "monthly" as const, currency: "USD" as const };
    await expect(t.mutation(internal.billing.reserveCheckout, { ...booking, tier: "pro" })).rejects.toThrow("unavailable");
    const reserved = await t.mutation(internal.billing.reserveCheckout, { ...booking, tier: "starter" });
    if (reserved.portal) throw new Error("Expected a saved reservation.");
    expect(reserved.attempt).toMatchObject({ tier: "starter", productId: "prod_starter_monthly", amount: 19.5 });
    const attemptId = reserved.attempt._id;
    await expect(t.mutation(internal.billing.reserveCheckout, booking)).rejects.toThrow("existing checkout");
    const now = Date.now();
    const subscription = {
      subscription_id: "sub_starter", customer: { customer_id: "cust_starter" },
      product_id: "prod_starter_monthly", amount: "19.50", currency: "USD", quantity: 1, status: "active",
      billing_cycle: { interval: "month", frequency: 1 }, created_at: new Date(now).toISOString(),
      current_period_end: new Date(now + 86_400_000).toISOString(), metadata: { user_id: owner.id, checkout_attempt_id: attemptId },
    };
    const webhook = (id: string, data: unknown, validSignature = true) => {
      const body = JSON.stringify({ id, type: "customer.subscription.created", organization_id: "org_tier_test", created_at: new Date().toISOString(), data });
      const stamp = Math.floor(Date.now() / 1000);
      const sig = createHmac("sha256", validSignature ? "whsec_tier_test" : "forged").update(stamp + "." + body).digest("hex");
      return t.action(internal.bachs.processWebhook, { body, headers: { "x-bachs-signature-v2": "t=" + stamp + ",v1=" + sig } });
    };
    expect(await webhook("evt_forged", subscription, false)).toEqual({ status: 400 });
    await expect(webhook("evt_wrong_price", { ...subscription, amount: "10.00" })).rejects.toThrow("does not match");
    await expect(webhook("evt_wrong_owner", { ...subscription, metadata: { ...subscription.metadata, user_id: other.id } })).rejects.toThrow("ownership");
    await expect(webhook("evt_wrong_period", { ...subscription, billing_cycle: { interval: "year", frequency: 1 } })).rejects.toThrow("does not match");
    expect(await owner.as.query(api.billing.checkoutConfirmation, { reference: attemptId })).toBeNull();
    expect(await webhook("evt_valid", subscription)).toEqual({ status: 200 });
    expect(await webhook("evt_valid", subscription)).toEqual({ status: 200 });
    expect(await owner.as.query(api.billing.checkoutConfirmation, { reference: attemptId })).toBe("paid");
    expect(await owner.as.query(api.plans.queries.overview, args)).toMatchObject({ plan: "starter", limits: { seats: 2 } });
    // Retiring a product disables new sales and preserves the already-bound renewal terms.
    vi.stubEnv("BACHS_STARTER_MONTHLY", undefined);
    expect(await webhook("evt_retired", { ...subscription, metadata: {} })).toEqual({ status: 200 });
    expect((await owner.as.query(api.billing.getMine, {})).plan).toBe("starter");
  } finally { vi.unstubAllEnvs(); }
});
