/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import authSchema from "../convex/betterAuth/schema";
import { api, components, internal } from "../convex/_generated/api";

const modules = import.meta.glob(["../convex/**/*.ts", "!../convex/betterAuth/**"]);
const authModules = import.meta.glob("../convex/betterAuth/**/*.ts");
const adminEmail = "admin@example.com";

beforeEach(() => vi.stubEnv("CULIO_ADMIN_EMAILS", adminEmail));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

async function setup() {
  const t = convexTest(schema, modules);
  t.registerComponent("betterAuth", authSchema, authModules);
  async function user(email: string, verified = true) {
    const record = await t.mutation(components.betterAuth.adapter.create, { input: {
      model: "user", data: { name: email.split("@")[0], email, emailVerified: verified, createdAt: Date.now(), updatedAt: Date.now() },
    } });
    const session = await t.mutation(components.betterAuth.adapter.create, { input: {
      model: "session", data: { userId: record._id, token: `secret-${email}`, expiresAt: Date.now() + 60000, createdAt: Date.now(), updatedAt: Date.now() },
    } });
    return { id: record._id, as: t.withIdentity({ subject: record._id, sessionId: session._id }) };
  }
  const admin = await user(adminEmail);
  const customer = await user("customer@example.com");
  const other = await user("other@example.com");
  return { t, user, admin, customer, other };
}

test("anonymous, ordinary and unverified accounts cannot list or delete customers", async () => {
  const { t, user, customer } = await setup();
  const unverified = await user("unverified@example.com", false);
  vi.stubEnv("CULIO_ADMIN_EMAILS", `${adminEmail},unverified@example.com`);
  for (const client of [t, customer.as, unverified.as]) {
    await expect(client.query(api.adminCustomers.list, { paginationOpts: { cursor: null, numItems: 50 } })).rejects.toThrow(/Admin access/);
    await expect(client.mutation(api.adminCustomers.deleteCustomer, { userId: customer.id, confirmationEmail: "customer@example.com" })).rejects.toThrow(/Admin access/);
  }
});

test("list joins business and effective billing and never returns auth secrets", async () => {
  const { t, admin, customer } = await setup();
  await t.run(async ctx => {
    await ctx.db.insert("onboarding", { userId: customer.id, businessName: "Test Business", country: "Ghana", city: "Accra", branches: 2, phone: "+233241234567", currentStep: 2, updatedAt: Date.now() });
    await ctx.db.insert("billing", { userId: customer.id, plan: "culio", status: "active", currentPeriodEnd: Date.now() + 60000, cancelAtPeriodEnd: false, eventCreatedAt: 0, updatedAt: Date.now() });
  });
  await t.mutation(components.betterAuth.userPlans.update, { users: [{ userId: customer.id, plan: "Paid" }] });
  const result = await admin.as.query(api.adminCustomers.list, { paginationOpts: { cursor: null, numItems: 50 } });
  const record = result.page.find(row => row.id === customer.id);
  expect(record).toMatchObject({ business: { name: "Test Business", branches: 2 }, plan: "Paid", hasAccess: true, status: "active" });
  expect(JSON.stringify(result)).not.toContain("secret-");
  expect(result.page.find(row => row.id === admin.id)).toBeUndefined();
  expect(result.total).toBe(2);
});

test("plans come from the stored user field independently of effective billing access", async () => {
  const { t, admin, customer, other } = await setup();
  await t.run(async ctx => {
    await ctx.db.insert("billing", { userId: customer.id, plan: "free", status: "inactive", paidTestUntil: Date.now() + 60000, cancelAtPeriodEnd: false, eventCreatedAt: 0, updatedAt: Date.now() });
    await ctx.db.insert("billing", { userId: other.id, plan: "culio", status: "active", currentPeriodEnd: Date.now() - 60000, cancelAtPeriodEnd: false, eventCreatedAt: 0, updatedAt: Date.now() });
  });
  await t.mutation(components.betterAuth.userPlans.update, { users: [{ userId: customer.id, plan: "No Plan" }, { userId: other.id, plan: "Paid" }] });
  const result = await admin.as.query(api.adminCustomers.list, { paginationOpts: { cursor: null, numItems: 50 } });
  expect(result.page.find(row => row.id === customer.id)).toMatchObject({ plan: "No Plan", hasAccess: true });
  expect(result.page.find(row => row.id === other.id)).toMatchObject({ plan: "Paid", hasAccess: false, status: "expired" });
});

test("a missing database plan stays unset instead of being invented from billing", async () => {
  const { admin, customer } = await setup();
  const result = await admin.as.query(api.adminCustomers.list, { paginationOpts: { cursor: null, numItems: 50 } });
  expect(result.page.find(row => row.id === customer.id)?.plan).toBeNull();
});

test("pagination returns each customer once and excludes administrators from the total", async () => {
  const { admin } = await setup();
  const first = await admin.as.query(api.adminCustomers.list, { paginationOpts: { cursor: null, numItems: 2 } });
  expect(first.page).toHaveLength(2);
  expect(first.isDone).toBe(false);
  const second = await admin.as.query(api.adminCustomers.list, { paginationOpts: { cursor: first.continueCursor, numItems: 2 } });
  expect(new Set([...first.page, ...second.page].map(row => row.id)).size).toBe(2);
  expect(first.total).toBe(2);
  expect(second.total).toBe(2);
  expect(new Set([...first.page, ...second.page].map(row => row.number))).toEqual(new Set([1, 2]));
  expect(second.isDone).toBe(true);
});

test("wrong confirmation, admin accounts, live subscriptions and open checkouts are protected", async () => {
  const { t, admin, customer } = await setup();
  await expect(admin.as.mutation(api.adminCustomers.deleteCustomer, { userId: customer.id, confirmationEmail: "wrong@example.com" })).rejects.toThrow(/email/);
  await expect(admin.as.mutation(api.adminCustomers.deleteCustomer, { userId: admin.id, confirmationEmail: adminEmail })).rejects.toThrow(/Administrator/);
  const billingId = await t.run(ctx => ctx.db.insert("billing", { userId: customer.id, plan: "culio", status: "active", subscriptionId: "sub", cancelAtPeriodEnd: false, eventCreatedAt: 0, updatedAt: Date.now() }));
  await expect(admin.as.mutation(api.adminCustomers.deleteCustomer, { userId: customer.id, confirmationEmail: "customer@example.com" })).rejects.toThrow(/Cancel/);
  await t.run(async ctx => {
    await ctx.db.patch(billingId, { status: "canceled" });
    await ctx.db.insert("billingCheckouts", { userId: customer.id, frequency: "monthly", state: "ready", expiresAt: Date.now() + 60000, createdAt: Date.now() });
  });
  await expect(admin.as.mutation(api.adminCustomers.deleteCustomer, { userId: customer.id, confirmationEmail: "customer@example.com" })).rejects.toThrow(/open checkout/);
  expect(await t.query(components.betterAuth.adapter.findOne, { model: "user", where: [{ field: "_id", value: customer.id }] })).not.toBeNull();
});

test("deletion removes customer data and sessions while preserving other accounts", async () => {
  const { t, admin, customer, other } = await setup();
  await t.run(async ctx => {
    await ctx.db.insert("billing", { userId: customer.id, plan: "free", status: "inactive", cancelAtPeriodEnd: false, eventCreatedAt: 0, updatedAt: Date.now() });
    await ctx.db.insert("onboarding", { userId: customer.id, businessName: "Delete me", country: "Ghana", city: "Accra", branches: 1, currentStep: 1, updatedAt: Date.now() });
    await ctx.db.insert("agentPreviewUsage", { userId: customer.id, requests: [] });
    await ctx.db.insert("agentPreviewUsage", { userId: other.id, requests: [] });
    await ctx.db.insert("signupAlerts", { userId: customer.id, email: "customer@example.com", number: 2, status: "pending", attempts: 0, createdAt: Date.now() });
  });
  await t.mutation(components.betterAuth.adapter.create, { input: { model: "account", data: { userId: customer.id, accountId: "google-customer", providerId: "google", accessToken: "private-token", createdAt: Date.now(), updatedAt: Date.now() } } });
  for (let index = 0; index < 103; index++) {
    await t.mutation(components.betterAuth.adapter.create, { input: { model: "session", data: { userId: customer.id, token: `extra-session-${index}`, expiresAt: Date.now() + 60000, createdAt: Date.now(), updatedAt: Date.now() } } });
  }
  await t.mutation(components.betterAuth.adapter.create, { input: { model: "verification", data: { identifier: "email-verification-otp-customer@example.com", value: "hashed-otp", expiresAt: Date.now() + 60000, createdAt: Date.now(), updatedAt: Date.now() } } });
  await expect(admin.as.mutation(api.adminCustomers.deleteCustomer, { userId: customer.id, confirmationEmail: "customer@example.com" })).resolves.toEqual({ deleted: true });
  for (const model of ["user", "session", "account"] as const) {
    const result = await t.query(components.betterAuth.adapter.findMany, { model, where: [{ field: model === "user" ? "_id" : "userId", value: customer.id }], paginationOpts: { cursor: null, numItems: 100 } });
    expect(result.page).toHaveLength(0);
  }
  await expect(customer.as.query(api.auth.getCurrentUser, {})).rejects.toThrow(/Unauthenticated/);
  const remaining = await t.run(ctx => ctx.db.query("agentPreviewUsage").collect());
  expect(remaining.map(row => row.userId)).toEqual([other.id]);
  const verify = await t.query(components.betterAuth.adapter.findMany, { model: "verification", paginationOpts: { cursor: null, numItems: 100 } });
  expect(verify.page).toHaveLength(0);
});

test("an oversized cleanup rolls back earlier writes, including component session deletion", async () => {
  const { t, admin, customer } = await setup();
  await t.run(async ctx => {
    for (let index = 0; index < 2000; index++) await ctx.db.insert("agentPreviewUsage", { userId: customer.id, requests: [] });
  });
  await expect(admin.as.mutation(api.adminCustomers.deleteCustomer, { userId: customer.id, confirmationEmail: "customer@example.com" })).rejects.toThrow(/larger data cleanup/);
  expect(await customer.as.query(api.auth.getCurrentUser, {})).toMatchObject({ email: "customer@example.com" });
  expect(await t.run(ctx => ctx.db.query("agentPreviewUsage").collect())).toHaveLength(2000);
});

test("signup reconciliation excludes approved admins without removing their login identities", async () => {
  const { t, admin } = await setup();
  vi.stubEnv("CONVEX_CLOUD_URL", "https://useful-elk-304.convex.cloud");
  await t.run(ctx => ctx.db.insert("signupCounter", { count: 3 }));
  expect(await t.mutation(internal.signupAlerts.reconcileCounter, {})).toBe(2);
  expect(await t.run(ctx => ctx.db.query("signupCounter").first())).toMatchObject({ count: 2 });
  expect(await admin.as.query(api.auth.getCurrentUser, {})).toMatchObject({ email: adminEmail });
});

test("new admin identities do not create signup alerts or change the customer count", async () => {
  const { t, admin } = await setup();
  vi.stubEnv("CONVEX_CLOUD_URL", "https://useful-elk-304.convex.cloud");
  vi.stubEnv("SIGNUP_ALERTS_ENABLED", "true");
  await t.run(ctx => ctx.db.insert("signupCounter", { count: 2 }));
  const doc = await t.query(components.betterAuth.adapter.findOne, { model: "user", where: [{ field: "_id", value: admin.id }] });
  await t.mutation(internal.auth.onCreate, { model: "user", doc });
  expect(await t.run(ctx => ctx.db.query("signupAlerts").collect())).toHaveLength(0);
  expect(await t.run(ctx => ctx.db.query("signupCounter").first())).toMatchObject({ count: 2 });
});

test("queued admin alerts never send or schedule retries after an account becomes an admin", async () => {
  const { t, admin } = await setup();
  vi.stubEnv("CONVEX_CLOUD_URL", "https://useful-elk-304.convex.cloud");
  vi.stubEnv("SIGNUP_ALERTS_ENABLED", "true");
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "test-only");
  vi.stubEnv("TELEGRAM_CHAT_ID", "test-only");
  const fetchSpy = vi.fn(() => { throw new Error("Admin alerts must never contact Telegram"); });
  vi.stubGlobal("fetch", fetchSpy);
  const alertId = await t.run(ctx => ctx.db.insert("signupAlerts", { userId: admin.id, email: adminEmail, number: 3, status: "pending", attempts: 0, createdAt: Date.now() }));
  await t.action(internal.signupAlerts.send, { alertId });
  await t.mutation(internal.signupAlerts.finish, { alertId, sent: false, deliveredChats: [] });
  expect(fetchSpy).not.toHaveBeenCalled();
  expect(await t.run(ctx => ctx.db.get(alertId))).toMatchObject({ attempts: 0 });
});

test("ordinary customer signup still creates its alert using the customer-only count", async () => {
  const { t, customer } = await setup();
  vi.stubEnv("CONVEX_CLOUD_URL", "https://useful-elk-304.convex.cloud");
  vi.stubEnv("SIGNUP_ALERTS_ENABLED", "true");
  const doc = await t.query(components.betterAuth.adapter.findOne, { model: "user", where: [{ field: "_id", value: customer.id }] });
  await t.mutation(internal.auth.onCreate, { model: "user", doc });
  expect(await t.run(ctx => ctx.db.query("signupAlerts").collect())).toMatchObject([{ email: "customer@example.com", number: 2 }]);
});
