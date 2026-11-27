import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { campaignStats, seedDemo } from "../convex/campaigns/lib";
import { upsertContactByPhone, type ContactInput } from "../convex/core/contacts";
import { readStats } from "../convex/core/events";
import type { Actor } from "../convex/core/tenancy";
import { grantSmsCredits, readUsage } from "../convex/core/usage";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex, type TestConvex, type TestUser } from "./helpers/workspace";

const gate = vi.hoisted(() => ({ live: false }));
vi.mock("../convex/core/hooks", async importOriginal => {
  const actual = await importOriginal<typeof import("../convex/core/hooks")>();
  return { ...actual, canSendLive: async () => gate.live };
});
const spy = vi.hoisted(() => ({ calls: 0 }));
vi.mock("../convex/messaging/providers/index", async importOriginal => {
  const actual = await importOriginal<typeof import("../convex/messaging/providers/index")>();
  return {
    ...actual,
    getAdapter: (provider: string) => provider === "spy"
      ? { send: async () => ({ ok: true, providerMessageId: `spy_${++spy.calls}` }) }
      : actual.getAdapter(provider),
  };
});

const NOON_ACCRA = Date.parse("2026-11-25T12:00:00Z");
const system: Actor = { type: "system" };
let random = 0.99; // demo: delivered, never read, no reply

beforeEach(() => {
  vi.useFakeTimers({ now: NOON_ACCRA });
  vi.spyOn(Math, "random").mockImplementation(() => random);
  random = 0.99;
  gate.live = false;
  spy.calls = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function setup() {
  const t = setupConvex();
  const owner = await createUser(t, "owner@example.com");
  const ws = await createWorkspace(t, owner);
  return { t, owner, ...ws };
}

async function contacts(t: TestConvex, businessId: Id<"businesses">, rows: Array<Partial<ContactInput>>) {
  const ids: Id<"contacts">[] = [];
  for (const [index, defaults] of rows.entries()) {
    const phone = `+2332413${String(index).padStart(5, "0")}`;
    ids.push((await t.run(ctx => upsertContactByPhone(ctx, {
      businessId, phone, source: "manual", actor: system, defaults: { consent: { status: "granted" }, ...defaults },
    }))).contactId);
  }
  return ids;
}

const SMS_BODY = "Hi {{first_name}}, 20% off at {{business_name}} today. Reply STOP to opt out.";

/** A complete SMS campaign draft to everyone (dynamic segment with no rules), test sent and confirmed. */
async function readyCampaign(t: TestConvex, user: TestUser, businessId: Id<"businesses">, overrides: { strategy?: "sms_only" | "whatsapp_then_sms" | "whatsapp_only"; templateId?: Id<"templates"> } = {}) {
  const segmentId = await user.as.mutation(api.segments.mutations.create, { businessId, name: "Everyone", type: "dynamic", rules: { match: "all", include: [], exclude: [] } });
  const campaignId = await user.as.mutation(api.campaigns.mutations.create, { businessId, goal: "promo", name: "Weekend promo", segmentId });
  await user.as.mutation(api.campaigns.mutations.update, {
    businessId, campaignId, channelStrategy: overrides.strategy ?? "sms_only",
    message: { body: SMS_BODY, templateId: overrides.templateId ?? null, variableDefaults: { first_name: "there" } },
    confirmations: { consent: true, smsOptOut: true },
  });
  await user.as.mutation(api.campaigns.mutations.sendTest, { businessId, campaignId, phone: "0209999999" });
  return { campaignId, segmentId };
}

async function approvedTemplate(t: TestConvex, businessId: Id<"businesses">) {
  return t.run(ctx => ctx.db.insert("templates", {
    businessId, name: "Promo", category: "promo", channel: "both", language: "en", body: "Hi {{first_name}}, 20% off at {{business_name}} today!",
    smsBody: SMS_BODY, variables: ["first_name", "business_name"], buttons: [], waCategory: "marketing", status: "approved",
    createdBy: "system", createdAt: 0, updatedAt: 0,
  }));
}

const runAll = (t: TestConvex) => t.finishAllScheduledFunctions(vi.runAllTimers, 100_000);
const tick = async (t: TestConvex, ms = 1) => {
  vi.advanceTimersByTime(ms);
  await t.finishInProgressScheduledFunctions();
};
const campaignMessages = (t: TestConvex, campaignId: Id<"campaigns">) =>
  t.run(async ctx => (await ctx.db.query("messages").collect()).filter(message => message.campaignId === campaignId));

describe("drafts and permissions", () => {
  test("non-members get NOT_FOUND; roles follow the matrix", async () => {
    const { t, owner, businessId } = await setup();
    const campaignId = await owner.as.mutation(api.campaigns.mutations.create, { businessId, goal: "winback" });
    const stranger = await createUser(t, "stranger@example.com");
    const agent = await createUser(t, "agent@example.com");
    const analyst = await createUser(t, "analyst@example.com");
    const marketer = await createUser(t, "marketer@example.com");
    await addMember(t, businessId, agent, "agent");
    await addMember(t, businessId, analyst, "analyst");
    await addMember(t, businessId, marketer, "marketer");
    await expectAppError(stranger.as.query(api.campaigns.queries.get, { businessId, campaignId }), "NOT_FOUND");
    await expectAppError(stranger.as.mutation(api.campaigns.mutations.create, { businessId, goal: "promo" }), "NOT_FOUND");
    await expectAppError(agent.as.mutation(api.campaigns.mutations.create, { businessId, goal: "promo" }), "FORBIDDEN");
    await expectAppError(analyst.as.mutation(api.campaigns.mutations.launch, { businessId, campaignId }), "FORBIDDEN");
    await expectAppError(marketer.as.mutation(api.campaigns.mutations.approve, { businessId, campaignId }), "FORBIDDEN");
    expect((await analyst.as.query(api.campaigns.queries.get, { businessId, campaignId })).campaign.name).toMatch(/^Winback – /);
    const otherOwner = await createUser(t, "other@example.com");
    const other = await createWorkspace(t, otherOwner);
    await expectAppError(otherOwner.as.mutation(api.campaigns.mutations.update, { businessId: other.businessId, campaignId, name: "x" }), "NOT_FOUND");
  });

  test("message edits clear the test send; bad links and non-drafts are refused", async () => {
    const { t, owner, businessId } = await setup();
    await contacts(t, businessId, [{}]);
    const { campaignId } = await readyCampaign(t, owner, businessId);
    expect((await t.run(ctx => ctx.db.get(campaignId)))?.test).toMatchObject({ toPhone: "+233209999999" });
    await expectAppError(owner.as.mutation(api.campaigns.mutations.sendTest, { businessId, campaignId, phone: "0209999999" }), "RATE_LIMITED");
    await owner.as.mutation(api.campaigns.mutations.update, { businessId, campaignId, builderStep: 5 });
    expect((await t.run(ctx => ctx.db.get(campaignId)))?.test).toBeDefined();
    await owner.as.mutation(api.campaigns.mutations.update, { businessId, campaignId, message: { body: SMS_BODY + " New!" } });
    expect((await t.run(ctx => ctx.db.get(campaignId)))?.test).toBeUndefined();
    await expectAppError(owner.as.mutation(api.campaigns.mutations.update, { businessId, campaignId, message: { cta: { label: "Book", url: "javascript:alert(1)" } } }), "VALIDATION");
    await expectAppError(owner.as.mutation(api.campaigns.mutations.launch, { businessId, campaignId }), "VALIDATION");
    vi.advanceTimersByTime(31_000);
    await owner.as.mutation(api.campaigns.mutations.sendTest, { businessId, campaignId, phone: "0209999999" });
    // The test message is not part of the campaign's stats.
    expect((await t.run(ctx => campaignStats(ctx, campaignId))).sent).toBe(0);
    await owner.as.mutation(api.campaigns.mutations.launch, { businessId, campaignId });
    await expectAppError(owner.as.mutation(api.campaigns.mutations.update, { businessId, campaignId, name: "Renamed" }), "CONFLICT");
    await expectAppError(owner.as.mutation(api.campaigns.mutations.remove, { businessId, campaignId }), "CONFLICT");
  });

  test("launch validation: WhatsApp template, opt-out language, consent confirmation, audience, live plan gate", async () => {
    const { t, owner, businessId, smsChannelId } = await setup();
    await contacts(t, businessId, [{}, {}]);
    const { campaignId } = await readyCampaign(t, owner, businessId);
    const launch = () => owner.as.mutation(api.campaigns.mutations.launch, { businessId, campaignId });
    await owner.as.mutation(api.campaigns.mutations.update, { businessId, campaignId, channelStrategy: "whatsapp_then_sms" });
    expect((await expectAppError(launch(), "VALIDATION")).message).toMatch(/approved template/);
    vi.advanceTimersByTime(31_000);
    // Free text can't open a WhatsApp conversation, so the test send itself is blocked.
    expect((await expectAppError(owner.as.mutation(api.campaigns.mutations.sendTest, { businessId, campaignId, phone: "0209999999" }), "SEND_BLOCKED")).reason).toBe("window_closed");
    const templateId = await approvedTemplate(t, businessId);
    await owner.as.mutation(api.campaigns.mutations.update, { businessId, campaignId, channelStrategy: "sms_only", message: { body: "20% off today!" } });
    vi.advanceTimersByTime(31_000);
    await owner.as.mutation(api.campaigns.mutations.sendTest, { businessId, campaignId, phone: "0209999999" });
    expect((await expectAppError(launch(), "VALIDATION")).message).toMatch(/opt-out language/);
    await owner.as.mutation(api.campaigns.mutations.update, { businessId, campaignId, message: { templateId }, confirmations: { consent: false, smsOptOut: true } });
    vi.advanceTimersByTime(31_000);
    await owner.as.mutation(api.campaigns.mutations.sendTest, { businessId, campaignId, phone: "0209999999" });
    expect((await expectAppError(launch(), "VALIDATION")).message).toMatch(/agreed to receive/);
    await owner.as.mutation(api.campaigns.mutations.update, { businessId, campaignId, confirmations: { consent: true, smsOptOut: true } });
    await t.run(async ctx => { for (const c of await ctx.db.query("contacts").collect()) await ctx.db.patch(c._id, { consent: { status: "unknown" } }); });
    expect((await expectAppError(launch(), "VALIDATION")).message).toMatch(/No one in this audience/);
    await t.run(async ctx => { for (const c of await ctx.db.query("contacts").collect()) await ctx.db.patch(c._id, { consent: { status: "granted" } }); });
    await t.run(ctx => ctx.db.patch(smsChannelId, { provider: "sms:test" }));
    expect((await expectAppError(launch(), "PLAN_LIMIT")).feature).toBe("live_channels");
    await t.run(ctx => ctx.db.patch(smsChannelId, { status: "disconnected" }));
    await expectAppError(launch(), "CHANNEL_NOT_READY");
  });
});

describe("sending", () => {
  test("an SMS campaign skips excluded contacts, sends once to everyone else and completes with exact counts", async () => {
    const { t, owner, businessId } = await setup();
    const ids = await contacts(t, businessId, [
      { firstName: "Ama" }, { firstName: "Kofi" }, {}, { firstName: "Esi" },
      { consent: { status: "unknown" } }, { consent: { status: "do_not_message" } },
    ]);
    const { campaignId } = await readyCampaign(t, owner, businessId);
    const estimate = await owner.as.query(api.campaigns.queries.estimate, { businessId, campaignId });
    // 6 contacts + the test contact (consent unknown → excluded).
    expect(estimate).toMatchObject({ audience: 7, smsReachable: 4, whatsappReachable: 0, excluded: { noConsent: 2, optedOut: 1 }, smsCredits: 0, exact: true });
    await owner.as.mutation(api.campaigns.mutations.launch, { businessId, campaignId });
    expect((await t.run(ctx => ctx.db.get(campaignId)))?.status).toBe("running");
    await runAll(t);
    const campaign = await t.run(ctx => ctx.db.get(campaignId));
    expect(campaign).toMatchObject({ status: "completed", audience: { contactCount: 7 } });
    const recipients = await t.run(ctx => ctx.db.query("campaignRecipients").withIndex("by_campaign_contact", q => q.eq("campaignId", campaignId)).collect());
    expect(recipients).toHaveLength(7);
    expect(recipients.filter(row => row.status === "delivered")).toHaveLength(4);
    expect(recipients.filter(row => row.status === "skipped").map(row => row.skipReason).sort()).toEqual(["no_consent", "no_consent", "opted_out"]);
    const messages = await campaignMessages(t, campaignId);
    expect(messages).toHaveLength(4);
    expect(new Set(messages.map(message => message.contactId)).size).toBe(4);
    expect(messages.find(message => message.contactId === ids[2])?.body).toBe("Hi there, 20% off at owner's business today. Reply STOP to opt out.");
    expect(await t.run(ctx => campaignStats(ctx, campaignId))).toMatchObject({ queued: 4, skipped: 3, sent: 4, delivered: 4, failed: 0 });
    const day = "2026-11-25";
    const [sent] = await t.run(ctx => readStats(ctx, { businessId, metric: "campaigns_sent", dim: "goal:promo", fromDay: day, toDay: day }));
    expect(sent.count).toBe(1);
    const [delivered] = await t.run(ctx => readStats(ctx, { businessId, metric: "messages_delivered", dim: `campaign:${campaignId}`, fromDay: day, toDay: day }));
    expect(delivered.count).toBe(4);
    const timeline = await owner.as.query(api.campaigns.queries.timeline, { businessId, campaignId });
    expect(timeline.map(event => event.type)).toEqual(["campaign.completed", "campaign.launched"]);
    expect(timeline[0].summary).toBe('Campaign "Weekend promo" delivered to 4 contacts.');
    const list = await owner.as.query(api.campaigns.queries.list, { businessId, status: "completed", paginationOpts: { cursor: null, numItems: 10 } });
    expect(list.page[0].stats.delivered).toBe(4);
  });

  test("concurrent dispatch never sends a recipient twice", async () => {
    const { t, owner, businessId } = await setup();
    await contacts(t, businessId, Array.from({ length: 30 }, () => ({})));
    const { campaignId } = await readyCampaign(t, owner, businessId);
    await owner.as.mutation(api.campaigns.mutations.launch, { businessId, campaignId });
    await tick(t); // materialize
    await Promise.all([1, 2, 3].map(() => t.mutation(internal.campaigns.internal.dispatch, { campaignId })));
    await runAll(t);
    const messages = await campaignMessages(t, campaignId);
    expect(messages).toHaveLength(30);
    expect(new Set(messages.map(message => message.contactId)).size).toBe(30);
    expect((await t.run(ctx => ctx.db.get(campaignId)))?.status).toBe("completed");
  });

  test("WhatsApp first, SMS fallback: a failed WhatsApp message gets the SMS after the fallback delay", async () => {
    const { t, owner, businessId } = await setup();
    const [ama] = await contacts(t, businessId, [{ firstName: "Ama", whatsapp: "yes" }]);
    const templateId = await approvedTemplate(t, businessId);
    const { campaignId } = await readyCampaign(t, owner, businessId, { strategy: "whatsapp_then_sms", templateId });
    await t.run(async ctx => { for (const c of await ctx.db.query("contacts").collect()) if (c._id !== ama) await ctx.db.patch(c._id, { deletedAt: 1 }); });
    random = 0.01; // demo: WhatsApp fails as invalid_number
    await owner.as.mutation(api.campaigns.mutations.launch, { businessId, campaignId });
    const recipientNow = () => t.run(ctx => ctx.db.query("campaignRecipients").withIndex("by_campaign_contact", q => q.eq("campaignId", campaignId).eq("contactId", ama)).first());
    for (let step = 0; step < 20 && (await recipientNow())?.status !== "failed"; step++) await tick(t, 1_000);
    const failedFirst = await recipientNow();
    expect(failedFirst).toMatchObject({ status: "failed", channel: "whatsapp", skipReason: "invalid_number" });
    random = 0.99;
    await runAll(t);
    const recipient = await t.run(ctx => ctx.db.query("campaignRecipients").withIndex("by_campaign_contact", q => q.eq("campaignId", campaignId).eq("contactId", ama)).first());
    expect(recipient).toMatchObject({ status: "delivered", channel: "sms" });
    expect(recipient?.fallbackMessageId).toBeDefined();
    const messages = await campaignMessages(t, campaignId);
    expect(messages.map(message => [message.channelType, message.status])).toEqual([["whatsapp", "failed"], ["sms", "delivered"]]);
    expect(messages[1].body).toBe(SMS_BODY.replace("{{first_name}}", "Ama").replace("{{business_name}}", "owner's business"));
    expect(await t.run(ctx => campaignStats(ctx, campaignId))).toMatchObject({ sent: 2, failed: 1, delivered: 1 });
    expect((await t.run(ctx => ctx.db.get(campaignId)))?.status).toBe("completed");
  });

  test("cancelling mid-send stops further sends within one batch", async () => {
    const { t, owner, businessId } = await setup();
    await contacts(t, businessId, Array.from({ length: 70 }, () => ({})));
    const { campaignId } = await readyCampaign(t, owner, businessId);
    await owner.as.mutation(api.campaigns.mutations.launch, { businessId, campaignId });
    await tick(t); // materialize
    await tick(t); // first dispatch batch (50)
    expect(await campaignMessages(t, campaignId)).toHaveLength(50);
    await owner.as.mutation(api.campaigns.mutations.cancel, { businessId, campaignId });
    await runAll(t);
    const messages = await campaignMessages(t, campaignId);
    expect(messages).toHaveLength(50);
    expect(messages.every(message => message.status === "failed" ? message.failureReason === "cancelled" : true)).toBe(true);
    const skipped = await t.run(ctx => ctx.db.query("campaignRecipients").withIndex("by_campaign_status", q => q.eq("campaignId", campaignId).eq("status", "skipped")).collect());
    expect(skipped.filter(row => row.skipReason === "cancelled")).toHaveLength(20);
    expect((await t.run(ctx => ctx.db.get(campaignId)))?.status).toBe("cancelled");
  });

  test("scheduled launches validate the send window, run at their time, and can be cancelled", async () => {
    const { t, owner, businessId } = await setup();
    await contacts(t, businessId, [{}, {}]);
    const { campaignId } = await readyCampaign(t, owner, businessId);
    await expectAppError(owner.as.mutation(api.campaigns.mutations.launch, { businessId, campaignId, scheduledAt: Date.parse("2026-11-25T22:00:00Z") }), "VALIDATION");
    await expectAppError(owner.as.mutation(api.campaigns.mutations.launch, { businessId, campaignId, scheduledAt: NOON_ACCRA }), "VALIDATION");
    const at = Date.parse("2026-11-26T09:00:00Z");
    await owner.as.mutation(api.campaigns.mutations.launch, { businessId, campaignId, scheduledAt: at });
    expect(await t.run(ctx => ctx.db.get(campaignId))).toMatchObject({ status: "scheduled", scheduledAt: at });
    await runAll(t);
    const done = await t.run(ctx => ctx.db.get(campaignId));
    expect(done?.status).toBe("completed");
    expect(done?.launchedAt).toBeGreaterThanOrEqual(at);

    vi.advanceTimersByTime(60_000);
    const copy = await owner.as.mutation(api.campaigns.mutations.duplicate, { businessId, campaignId });
    await owner.as.mutation(api.campaigns.mutations.update, { businessId, campaignId: copy, confirmations: { consent: true, smsOptOut: true } });
    await owner.as.mutation(api.campaigns.mutations.sendTest, { businessId, campaignId: copy, phone: "0209999999" });
    await owner.as.mutation(api.campaigns.mutations.launch, { businessId, campaignId: copy, scheduledAt: Date.parse("2026-11-27T09:00:00Z") });
    await owner.as.mutation(api.campaigns.mutations.cancel, { businessId, campaignId: copy });
    await runAll(t);
    expect((await t.run(ctx => ctx.db.get(copy)))?.status).toBe("cancelled");
    expect(await campaignMessages(t, copy)).toHaveLength(0);
  });

  test("with approval required, marketers submit and an admin approves or rejects", async () => {
    const { t, owner, businessId } = await setup();
    await t.run(async ctx => {
      const settings = (await ctx.db.query("businessSettings").first())!;
      await ctx.db.patch(settings._id, { messaging: { ...settings.messaging, requireCampaignApproval: true } });
    });
    const marketer = await createUser(t, "marketer@example.com");
    const admin = await createUser(t, "admin@example.com");
    await addMember(t, businessId, marketer, "marketer");
    await addMember(t, businessId, admin, "admin");
    await contacts(t, businessId, [{}]);
    const { campaignId } = await readyCampaign(t, marketer, businessId);
    await expectAppError(marketer.as.mutation(api.campaigns.mutations.launch, { businessId, campaignId }), "FORBIDDEN");
    await marketer.as.mutation(api.campaigns.mutations.submitForApproval, { businessId, campaignId });
    const approvals = await t.run(ctx => ctx.db.query("notifications").collect());
    expect(approvals.map(row => [row.userId, row.type]).sort()).toEqual([[owner.id, "campaign_needs_approval"], [admin.id, "campaign_needs_approval"]].sort());
    await admin.as.mutation(api.campaigns.mutations.reject, { businessId, campaignId, reason: "Add the store hours." });
    expect(await t.run(ctx => ctx.db.get(campaignId))).toMatchObject({ status: "draft", failureDetail: "Add the store hours." });
    await marketer.as.mutation(api.campaigns.mutations.submitForApproval, { businessId, campaignId });
    await expectAppError(marketer.as.mutation(api.campaigns.mutations.update, { businessId, campaignId, name: "x" }), "CONFLICT");
    await admin.as.mutation(api.campaigns.mutations.approve, { businessId, campaignId });
    expect(await t.run(ctx => ctx.db.get(campaignId))).toMatchObject({ status: "running", approvedBy: admin.id });
    await runAll(t);
    expect((await t.run(ctx => ctx.db.get(campaignId)))?.status).toBe("completed");
    const done = (await t.run(ctx => ctx.db.query("notifications").collect())).filter(row => row.type === "campaign_completed");
    expect(done).toMatchObject([{ userId: marketer.id, href: `/dashboard/campaigns/${campaignId}` }]);
  });

  test("live SMS campaigns reserve credits at launch and release what's unused", async () => {
    const { t, owner, businessId, smsChannelId } = await setup();
    gate.live = true;
    await t.run(ctx => ctx.db.patch(smsChannelId, { provider: "spy" }));
    await t.run(ctx => grantSmsCredits(ctx, { businessId, amount: 100 }));
    await contacts(t, businessId, [{}, {}, {}]);
    const { campaignId } = await readyCampaign(t, owner, businessId);
    await owner.as.mutation(api.campaigns.mutations.launch, { businessId, campaignId });
    // 3 contacts + the test number (1 credit each; the test contact has unknown consent and is excluded).
    expect((await t.run(ctx => ctx.db.get(campaignId)))?.creditsReserved).toBe(3);
    expect(await t.run(ctx => readUsage(ctx, businessId))).toMatchObject({ smsCreditsReserved: 3 });
    await runAll(t);
    expect(await t.run(ctx => readUsage(ctx, businessId))).toMatchObject({ smsCreditBalance: 96, smsCreditsReserved: 0 });
    expect((await t.run(ctx => campaignStats(ctx, campaignId))).creditsUsed).toBe(3);
  });

  test("seedDemo creates two completed sample campaigns once", async () => {
    const { t, businessId } = await setup();
    const first = await t.run(ctx => seedDemo(ctx, businessId));
    expect(await t.run(ctx => seedDemo(ctx, businessId))).toEqual(first);
    expect(await t.run(ctx => campaignStats(ctx, first[0]))).toMatchObject({ sent: 840, delivered: 832, replies: 96 });
    expect((await t.run(ctx => ctx.db.query("campaigns").collect())).map(row => [row.name, row.status, row.createdBy]))
      .toEqual([["Rainy Day Promo", "completed", "system"], ["Win back inactive customers", "completed", "system"]]);
  });
});
