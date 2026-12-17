import { createHmac } from "node:crypto";
import { afterEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { createUser, setupConvex } from "./helpers/workspace";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("trial, first payment and scheduled cancellation each queue one production Telegram alert", async () => {
  vi.useFakeTimers();
  vi.stubEnv("SIGNUP_ALERTS_ENABLED", "true");
  vi.stubEnv("CONVEX_CLOUD_URL", "https://useful-elk-304.convex.cloud");
  const t = setupConvex();
  const customer = await createUser(t, "billing-alert@example.invalid");
  const workspace = { businessName: "Accra shop", branches: 1, country: "GH", city: "Accra" };
  await customer.as.mutation(api.onboarding.saveBusiness, workspace);
  await customer.as.mutation(api.workspace.mutations.bootstrap, {});
  await customer.as.mutation(api.workspace.mutations.bootstrap, {});

  const checkout = await t.mutation(internal.billing.reserveCheckout, {
    userId: customer.id, currency: "USD", frequency: "monthly",
  });
  if (checkout.portal) throw new Error("Expected a checkout reservation");
  const now = Date.now();
  const subscription = {
    userId: customer.id, attemptId: checkout.attempt._id, subscriptionId: "sub_alerts",
    customerId: "cus_alerts", frequency: "monthly" as const, status: "active",
    currentPeriodEnd: now + 30 * 86400000, subscriptionCreatedAt: now, cancelAtPeriodEnd: false,
  };
  const apply = (eventId: string, eventType: string, offset: number, patch = {}) => t.mutation(
    internal.billing.applySubscription, { ...subscription, eventId, eventType, eventCreatedAt: now + offset, ...patch },
  );
  const alerts = () => t.run(async ctx => (await ctx.db.query("signupAlerts").collect()).map(alert => alert.message));

  await apply("create", "customer.subscription.created", 0, { status: "trialing" });
  vi.stubEnv("BACHS_ENVIRONMENT", "production");
  vi.stubEnv("BACHS_API_KEY", "sk_live_test");
  vi.stubEnv("BACHS_WEBHOOK_SECRET", "whsec_billing_alerts");
  vi.stubEnv("BACHS_CULIO_MONTHLY", "prod_monthly");
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
    id: subscription.subscriptionId, customer: { customer_id: subscription.customerId },
    product_id: "prod_monthly", amount: "49", currency: "USD", quantity: 1, status: "active",
    billing_cycle: { interval: "month", frequency: 1 },
    created_at: new Date(now).toISOString(), current_period_end: new Date(subscription.currentPeriodEnd).toISOString(),
    metadata: { user_id: customer.id, checkout_attempt_id: checkout.attempt._id },
  }))));
  const invoice = (id: string, amount: string, offset: number) => {
    const body = JSON.stringify({
      id, type: "invoice.paid", organization_id: "org_test", created_at: new Date(now + offset).toISOString(),
      data: { subscription: { subscription_id: subscription.subscriptionId }, amount_paid: amount },
    });
    const stamp = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", "whsec_billing_alerts").update(`${stamp}.${body}`).digest("hex");
    return t.action(internal.bachs.processWebhook, { body, headers: { "x-bachs-signature-v2": `t=${stamp},v1=${signature}` } });
  };
  expect(await invoice("trial-invoice", "0.00", 1)).toEqual({ status: 200 });
  expect(await alerts()).toEqual(["Free trial started for Accra shop (14 days)."]);
  await invoice("first", "49.00", 2);
  await invoice("first", "49.00", 2);
  await invoice("renewal", "49.00", 3);
  await apply("cancel", "customer.subscription.updated", 4, { cancelAtPeriodEnd: true });
  await apply("deleted", "customer.subscription.deleted", 5, { status: "canceled" });

  expect(await alerts()).toEqual([
    "Free trial started for Accra shop (14 days).",
    "Paid plan started (Culio, monthly, USD).",
    expect.stringMatching(/^Paid plan canceled\. Access ends \d{4}-\d{2}-\d{2} UTC\.$/),
  ]);
});

test("prepaid activation sends once and development sends nothing", async () => {
  vi.useFakeTimers();
  vi.stubEnv("SIGNUP_ALERTS_ENABLED", "true");
  vi.stubEnv("CONVEX_CLOUD_URL", "https://development.example.invalid");
  const t = setupConvex();
  const customer = await createUser(t, "prepaid-alert@example.invalid");
  await customer.as.mutation(api.onboarding.saveBusiness, {
    businessName: "Accra shop", branches: 1, country: "GH", city: "Accra",
  });
  await customer.as.mutation(api.workspace.mutations.bootstrap, {});
  expect(await t.run(ctx => ctx.db.query("signupAlerts").collect())).toHaveLength(0);

  vi.stubEnv("CONVEX_CLOUD_URL", "https://useful-elk-304.convex.cloud");
  async function pay(reference: string) {
    const checkout = await t.mutation(internal.billing.reserveCheckout, {
      userId: customer.id, currency: "GHS", frequency: "monthly",
    });
    if (checkout.portal) throw new Error("Expected a checkout reservation");
    const now = Date.now();
    const payment = {
      eventId: reference, eventCreatedAt: now, attemptId: checkout.attempt._id,
      checkoutId: reference, paymentId: reference, paidAt: now,
    };
    await t.mutation(internal.billing.applyPrepaidPayment, payment);
    await t.mutation(internal.billing.applyPrepaidPayment, { ...payment, eventId: reference + "-duplicate" });
  }
  await pay("initial");
  await pay("renewal");
  expect(await t.run(ctx => ctx.db.query("signupAlerts").collect())).toMatchObject([
    { message: "Paid plan started (prepaid, monthly, GHS).", email: customer.email },
  ]);
});
