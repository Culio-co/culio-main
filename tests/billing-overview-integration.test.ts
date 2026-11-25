import { expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { bumpStat } from "../convex/core/events";
import { addPeriodUsage, grantSmsCredits, reserveSmsCredits } from "../convex/core/usage";
import { HOUR } from "../convex/lib/time";
import { warningLevels } from "../convex/plans/usage";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex } from "./helpers/workspace";

const plans = api.plans.queries;
const page = { paginationOpts: { numItems: 10, cursor: null } };

async function setup() {
  const t = setupConvex();
  const owner = await createUser(t, "billing-overview-owner@example.invalid");
  const admin = await createUser(t, "billing-overview-admin@example.invalid");
  const agent = await createUser(t, "billing-overview-agent@example.invalid");
  const outsider = await createUser(t, "billing-overview-outsider@example.invalid");
  const workspace = await createWorkspace(t, owner);
  await addMember(t, workspace.businessId, admin, "admin");
  await addMember(t, workspace.businessId, agent, "agent");
  return { t, owner, admin, agent, outsider, ...workspace };
}

test("billing views scope usage, prepaid invoices, portal and credit activity by workspace and role", async () => {
  const { t, owner, admin, agent, outsider, businessId } = await setup();
  const other = await createWorkspace(t, outsider);
  const args = { businessId };
  const now = Date.now();
  await t.run(async ctx => {
    await addPeriodUsage(ctx, businessId, { whatsappMessages: 3, smsSegments: 2 });
    await bumpStat(ctx, { businessId, metric: "sms_credits_used", dims: [], sum: 4 });
    await grantSmsCredits(ctx, { businessId, amount: 600 });
    const campaignId = await ctx.db.insert("campaigns", {
      businessId, name: "Credit fixture", goal: "promo", status: "draft", builderStep: 1,
      audience: { type: "contacts" }, channelStrategy: "sms_only", fallbackAfterMinutes: 0,
      message: { body: "", variableDefaults: {} }, confirmations: { consent: false, smsOptOut: false },
      creditsReserved: 0, createdBy: owner.id, createdAt: now, updatedAt: now,
    });
    await reserveSmsCredits(ctx, { businessId, amount: 25, campaignId });
    await grantSmsCredits(ctx, { businessId: other.businessId, amount: 999 });
    for (const [name, userId, paidTest] of [["paid", owner.id, undefined], ["test", owner.id, true], ["other", outsider.id, undefined]] as const) {
      await ctx.db.insert("billingPayments", { userId, paymentId: name + "-payment", checkoutId: name + "-checkout",
        frequency: "monthly", amount: 200, currency: "GHS", paidAt: now, accessUntil: now + HOUR, paidTest });
    }
    await ctx.db.insert("billing", { userId: owner.id, plan: "culio", status: "active", customerId: "owner_customer",
      currentPeriodEnd: now + HOUR, cancelAtPeriodEnd: true, eventCreatedAt: 0, updatedAt: now });
  });
  await expectAppError(outsider.as.query(plans.overview, args), "NOT_FOUND");
  await expectAppError(agent.as.query(plans.creditLedger, { ...args, ...page }), "FORBIDDEN");
  await expectAppError(agent.as.query(plans.prepaidInvoices, { ...args, ...page }), "FORBIDDEN");
  await expectAppError(admin.as.action(api.bachs.openPortal, args), "FORBIDDEN");
  const ownerData = await owner.as.query(plans.overview, args);
  expect(ownerData).toMatchObject({
    plan: "growth", status: "active", canManage: true, canGrantTestCredits: false,
    used: { seats: 3 }, whatsapp: 3, smsMessages: 1, smsSegments: 2, creditsUsed: 4,
    credits: { balance: 600, reserved: 25, available: 575 },
    account: { currentPeriodEnd: now + HOUR, cancelAtPeriodEnd: true, hasPortal: true },
  });
  expect(await admin.as.query(plans.overview, args)).toMatchObject({ canManage: false, credits: ownerData.credits });
  expect((await admin.as.query(plans.prepaidInvoices, { ...args, ...page })).page).toEqual([
    expect.objectContaining({ amount: 200, frequency: "monthly" }),
  ]);
  expect((await owner.as.query(plans.creditLedger, { ...args, ...page })).page).toEqual(expect.arrayContaining([
    expect.objectContaining({ reason: "reserve", delta: -25 }), expect.objectContaining({ reason: "grant", delta: 600 }),
  ]));
  await t.run(async ctx => {
    const billing = await ctx.db.query("billing").withIndex("by_user", q => q.eq("userId", owner.id)).unique();
    await ctx.db.patch(billing!._id, { currentPeriodEnd: now - HOUR });
    await ctx.db.patch(businessId, { trialEndsAt: now - HOUR });
  });
  expect(await owner.as.query(plans.overview, args)).toMatchObject({ plan: "trial", status: "trial_expired", credits: ownerData.credits });
});

test("sandbox grants are owner-only and idempotent when retried concurrently", async () => {
  const { owner, admin, t, businessId } = await setup();
  const grant = api.plans.mutations.devGrantCredits;
  const args = { businessId, amount: 75, requestId: crypto.randomUUID() };
  await expectAppError(owner.as.mutation(grant, args), "FORBIDDEN");
  vi.stubEnv("BILLING_DEV_CONTROLS", "true");
  vi.stubEnv("BACHS_ENVIRONMENT", "sandbox");
  vi.stubEnv("CONVEX_CLOUD_URL", "https://tremendous-corgi-22.convex.cloud");
  try {
    await expectAppError(admin.as.mutation(grant, args), "FORBIDDEN");
    await expectAppError(owner.as.mutation(grant, { ...args, amount: 1001 }), "VALIDATION");
    await Promise.all([owner.as.mutation(grant, args), owner.as.mutation(grant, args)]);
    await expectAppError(owner.as.mutation(grant, { ...args, amount: 74 }), "CONFLICT");
    expect((await owner.as.query(plans.overview, { businessId })).credits.available).toBe(75);
    expect((await owner.as.query(plans.creditLedger, { businessId, ...page })).page).toHaveLength(1);
    const audits = await t.run(ctx => ctx.db.query("auditLog").withIndex("by_business_time", q => q.eq("businessId", businessId)).collect());
    expect(audits.filter(row => row.action === "billing.test_credits_granted")).toHaveLength(1);
  } finally { vi.unstubAllEnvs(); }
});

test("live warnings match the hourly sweep and notify once per threshold", async () => {
  const { t, owner, businessId } = await setup();
  const limits = { contacts: 100, seats: 10, activeAutomations: null };
  expect(warningLevels({ contacts: 70, seats: 9, activeAutomations: 10 }, limits, 100, 250, true))
    .toEqual({ contacts: 70, seats: 90, activeAutomations: 0, smsCredits: 70 });
  const set = (value: number) => t.run(async ctx => {
    const usage = await ctx.db.query("businessUsage").withIndex("by_business", q => q.eq("businessId", businessId)).unique();
    await ctx.db.patch(usage!._id, { contactCount: value });
  });
  const sweep = () => t.mutation(internal.plans.internal.usageSweep, { cursor: null });
  for (const value of [70, 90, 100]) {
    await set(value);
    expect((await owner.as.query(plans.notices, { businessId })).levels.contacts).toBe(value);
    await sweep();
    await sweep();
  }
  const rows = (await owner.as.query(api.notifications.queries.recent, { businessId })).items
    .filter(row => row.title.toLowerCase().includes("contact"));
  expect(rows.map(row => row.severity).sort()).toEqual(["critical", "info", "warning"]);
});
