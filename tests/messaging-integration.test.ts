import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import { ensureDemoChannels } from "../convex/channels/lib";
import { optOutContact, upsertContactByPhone } from "../convex/core/contacts";
import { getOrCreateConversation } from "../convex/core/conversations";
import { readEntityStats, readStats } from "../convex/core/events";
import type { Actor } from "../convex/core/tenancy";
import { grantSmsCredits, readUsage } from "../convex/core/usage";
import { checkSendability, enqueueMessage, renderMessage, type EnqueueArgs } from "../convex/messaging/lib";
import { isOptOutKeyword, stripRefToken } from "../convex/messaging/inbound";
import { demoAdapter, demoTemplateDecision, planDemoDelivery, planDemoReply } from "../convex/messaging/providers/demo";
import type { ContactInput } from "../convex/core/contacts";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex, type TestConvex } from "./helpers/workspace";

const gate = vi.hoisted(() => ({ live: false }));
vi.mock("../convex/core/hooks", async importOriginal => {
  const actual = await importOriginal<typeof import("../convex/core/hooks")>();
  return { ...actual, canSendLive: async () => gate.live };
});
const spy = vi.hoisted(() => ({ send: null as null | ((input: unknown) => Promise<unknown>) }));
vi.mock("../convex/messaging/providers/index", async importOriginal => {
  const actual = await importOriginal<typeof import("../convex/messaging/providers/index")>();
  return {
    ...actual,
    getAdapter: (provider: string) => provider === "spy" ? { send: (input: unknown) => spy.send!(input) } : actual.getAdapter(provider),
  };
});

const NOON_ACCRA = Date.parse("2026-11-25T12:00:00Z");
const system: Actor = { type: "system" };

beforeEach(() => {
  vi.useFakeTimers({ now: NOON_ACCRA });
  gate.live = false;
  spy.send = null;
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

async function contact(t: TestConvex, businessId: Id<"businesses">, defaults: Partial<ContactInput> = {}, phone = "0241234567") {
  const { contactId } = await t.run(ctx => upsertContactByPhone(ctx, {
    businessId, phone, source: "manual", actor: system,
    defaults: { firstName: "Ama", consent: { status: "granted", source: "test" }, ...defaults },
  }));
  return contactId;
}

async function check(t: TestConvex, businessId: Id<"businesses">, contactId: Id<"contacts">, args: Partial<Parameters<typeof checkSendability>[1]> = {}) {
  return t.run(async ctx => {
    const business = (await ctx.db.get(businessId))!;
    const c = (await ctx.db.get(contactId))!;
    const conversation = await ctx.db.query("conversations").withIndex("by_business_contact", q => q.eq("businessId", businessId).eq("contactId", contactId)).first();
    const result = await checkSendability(ctx, { business, contact: c, channelType: "sms", purpose: "marketing", hasApprovedTemplate: false, conversation, ...args });
    return result.ok ? { ok: true as const, deferUntil: result.deferUntil, provider: result.channel.provider } : result;
  });
}

async function addChannel(t: TestConvex, businessId: Id<"businesses">, type: "whatsapp" | "sms", provider: string) {
  return t.run(async ctx => {
    const demo = await ctx.db.query("channels").withIndex("by_business_type", q => q.eq("businessId", businessId).eq("type", type)).collect();
    for (const channel of demo) await ctx.db.patch(channel._id, { isDefault: false });
    return ctx.db.insert("channels", {
      businessId, type, provider, status: "connected", setupStep: 7, displayName: provider, phoneNumber: "+233200000000",
      capabilities: { twoWay: true, media: true, templates: true }, isDefault: true, createdAt: 0, updatedAt: 0,
    });
  });
}

async function openWindow(t: TestConvex, businessId: Id<"businesses">, contactId: Id<"contacts">) {
  await t.run(async ctx => {
    const conversationId = await getOrCreateConversation(ctx, { businessId, contactId, channelType: "whatsapp" });
    await ctx.db.patch(conversationId, { waWindowExpiresAt: Date.now() + 60_000 });
  });
}

const enqueue = (t: TestConvex, args: EnqueueArgs) => t.run(ctx => enqueueMessage(ctx, args));
const runScheduled = (t: TestConvex) => t.finishAllScheduledFunctions(vi.runAllTimers);
const message = (t: TestConvex, id: Id<"messages">) => t.run(ctx => ctx.db.get(id)) as Promise<Doc<"messages">>;

describe("checkSendability rules (one test per rule, in order)", () => {
  test("1. deleted contact → contact_deleted; invalid phone → invalid_number", async () => {
    const { t, businessId } = await setup();
    const a = await contact(t, businessId);
    await t.run(ctx => ctx.db.patch(a, { deletedAt: Date.now() }));
    expect(await check(t, businessId, a)).toEqual({ ok: false, reason: "contact_deleted" });
    const b = await contact(t, businessId, {}, "0201234567");
    await t.run(ctx => ctx.db.patch(b, { phone: "+2331" }));
    expect(await check(t, businessId, b)).toEqual({ ok: false, reason: "invalid_number" });
  });

  test("2. suppression or contact.optOut[channel] → opted_out (per channel)", async () => {
    const { t, businessId } = await setup();
    const a = await contact(t, businessId);
    await t.run(ctx => optOutContact(ctx, { contactId: a, channel: "sms", reason: "manual", actor: system }));
    expect(await check(t, businessId, a, { channelType: "sms" })).toEqual({ ok: false, reason: "opted_out" });
    await openWindow(t, businessId, a);
    expect((await check(t, businessId, a, { channelType: "whatsapp" })).ok).toBe(true);
    const b = await contact(t, businessId, {}, "0201234567");
    await t.run(async ctx => ctx.db.insert("suppressions", { businessId, phone: "+233201234567", channel: "all", reason: "complaint", createdAt: 0 }));
    expect(await check(t, businessId, b, { channelType: "sms" })).toEqual({ ok: false, reason: "opted_out" });
  });

  test("3. consent: do_not_message, marketing and service rules", async () => {
    const { t, businessId } = await setup();
    const dnm = await contact(t, businessId, { consent: { status: "do_not_message" } });
    expect(await check(t, businessId, dnm, { purpose: "service" })).toEqual({ ok: false, reason: "opted_out" });
    const unknown = await contact(t, businessId, { consent: { status: "unknown" } }, "0201234567");
    expect(await check(t, businessId, unknown)).toEqual({ ok: false, reason: "no_consent" });
    expect(await check(t, businessId, unknown, { purpose: "service" })).toEqual({ ok: false, reason: "no_consent" });
    await t.run(ctx => ctx.db.patch(unknown, { lastInboundAt: Date.now() - 6 * 86_400_000 }));
    expect((await check(t, businessId, unknown, { purpose: "service" })).ok).toBe(true);
    const serviceOnly = await contact(t, businessId, { consent: { status: "service_only" } }, "0551234567");
    expect(await check(t, businessId, serviceOnly)).toEqual({ ok: false, reason: "no_consent" });
    expect((await check(t, businessId, serviceOnly, { purpose: "service" })).ok).toBe(true);
    await t.run(async ctx => {
      const settings = (await ctx.db.query("businessSettings").first())!;
      await ctx.db.patch(settings._id, { consent: { ...settings.consent, marketingRequiresExplicitConsent: false } });
    });
    expect((await check(t, businessId, serviceOnly)).ok).toBe(true);
  });

  test("4. live (non-demo) channels fail closed with plan_limit until the plan gate allows them", async () => {
    const { t, businessId } = await setup();
    const a = await contact(t, businessId);
    await addChannel(t, businessId, "sms", "sms:test");
    expect(await check(t, businessId, a)).toEqual({ ok: false, reason: "plan_limit" });
    gate.live = true;
    await t.run(ctx => grantSmsCredits(ctx, { businessId, amount: 5 }));
    expect(await check(t, businessId, a)).toMatchObject({ ok: true, provider: "sms:test" });
  });

  test("5. no connected channel → channel_disconnected; WhatsApp unavailable → whatsapp_unavailable", async () => {
    const { t, businessId, smsChannelId } = await setup();
    const a = await contact(t, businessId);
    await t.run(ctx => ctx.db.patch(smsChannelId, { status: "disconnected" }));
    expect(await check(t, businessId, a)).toEqual({ ok: false, reason: "channel_disconnected" });
    await t.run(ctx => ctx.db.patch(a, { whatsapp: "no" }));
    expect(await check(t, businessId, a, { channelType: "whatsapp" })).toEqual({ ok: false, reason: "whatsapp_unavailable" });
  });

  test("6. WhatsApp window: free text needs an open window, otherwise an approved template", async () => {
    const { t, businessId } = await setup();
    const a = await contact(t, businessId);
    expect(await check(t, businessId, a, { channelType: "whatsapp" })).toEqual({ ok: false, reason: "window_closed" });
    expect(await check(t, businessId, a, { channelType: "whatsapp", hasTemplate: true })).toEqual({ ok: false, reason: "template_not_approved" });
    expect((await check(t, businessId, a, { channelType: "whatsapp", hasTemplate: true, hasApprovedTemplate: true })).ok).toBe(true);
    await openWindow(t, businessId, a);
    expect((await check(t, businessId, a, { channelType: "whatsapp" })).ok).toBe(true);
    expect(await check(t, businessId, a, { channelType: "whatsapp", hasTemplate: true })).toEqual({ ok: false, reason: "template_not_approved" });
    vi.setSystemTime(NOON_ACCRA + 120_000);
    expect(await check(t, businessId, a, { channelType: "whatsapp" })).toEqual({ ok: false, reason: "window_closed" });
  });

  test("7. live SMS needs available credits (or a reservation); demo SMS never does", async () => {
    const { t, businessId } = await setup();
    const a = await contact(t, businessId);
    expect((await check(t, businessId, a, { smsBody: "Hello" })).ok).toBe(true);
    gate.live = true;
    await addChannel(t, businessId, "sms", "sms:test");
    expect(await check(t, businessId, a, { smsBody: "x".repeat(200) })).toEqual({ ok: false, reason: "insufficient_credits" });
    await t.run(ctx => grantSmsCredits(ctx, { businessId, amount: 1 }));
    expect(await check(t, businessId, a, { smsBody: "x".repeat(200) })).toEqual({ ok: false, reason: "insufficient_credits" });
    expect((await check(t, businessId, a, { smsBody: "x".repeat(150) })).ok).toBe(true);
    expect(await check(t, businessId, a, { smsBody: "x", fromReservation: true })).toEqual({ ok: false, reason: "insufficient_credits" });
  });

  test("8. quiet hours defer marketing to the next window start; service is not deferred", async () => {
    const { t, businessId } = await setup();
    const a = await contact(t, businessId);
    vi.setSystemTime(Date.parse("2026-11-25T21:00:00Z"));
    expect(await check(t, businessId, a)).toEqual({ ok: true, provider: "demo", deferUntil: Date.parse("2026-11-26T08:00:00Z") });
    expect(await check(t, businessId, a, { purpose: "service" })).toEqual({ ok: true, provider: "demo", deferUntil: undefined });
  });

  test("test sends skip suppression and consent (steps 2–3) but nothing else", async () => {
    const { t, businessId } = await setup();
    const a = await contact(t, businessId, { consent: { status: "do_not_message" } });
    await t.run(ctx => optOutContact(ctx, { contactId: a, channel: "all", reason: "manual", actor: system }));
    expect((await check(t, businessId, a, { isTest: true })).ok).toBe(true);
    await t.run(ctx => ctx.db.patch(a, { deletedAt: 1 }));
    expect(await check(t, businessId, a, { isTest: true })).toEqual({ ok: false, reason: "contact_deleted" });
  });
});

describe("enqueue and delivery", () => {
  test("renderMessage fills known variables and blanks unknown ones", () => {
    expect(renderMessage("Hi {{ first_name }}, {{business_name}} misses you{{unknown}}! {{custom.vip_level}}", {
      first_name: "Ama", business_name: "Glow", "custom.vip_level": "Gold",
    })).toBe("Hi Ama, Glow misses you! Gold");
  });

  test("a demo message goes queued → sent → delivered → read with events and rollups", async () => {
    const { t, owner, businessId } = await setup();
    const a = await contact(t, businessId);
    await openWindow(t, businessId, a);
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const result = await enqueue(t, {
      businessId, contactId: a, channel: "whatsapp", body: "Hi {{first_name}} from {{business_name}}", purpose: "service",
      source: { type: "agent", userId: owner.id },
    });
    expect(result).toMatchObject({ ok: true, channelType: "whatsapp" });
    if (!result.ok) return;
    expect(await message(t, result.messageId)).toMatchObject({ status: "queued", body: "Hi Ama from owner's business", attempts: 0 });
    await runScheduled(t);
    const sent = await message(t, result.messageId);
    expect(sent).toMatchObject({ status: "read", attempts: 1 });
    expect(sent.providerMessageId).toMatch(/^demo_/);
    expect(sent.deliveredAt).toBeTypeOf("number");
    const types = (await t.run(ctx => ctx.db.query("events").collect())).map(event => event.type);
    expect(types).toEqual(expect.arrayContaining(["message.sent", "message.delivered", "message.read"]));
    const day = "2026-11-25";
    const [read] = await t.run(ctx => readStats(ctx, { businessId, metric: "messages_read", dim: "channel:whatsapp", fromDay: day, toDay: day }));
    expect(read.count).toBe(1);
    expect((await t.run(ctx => readUsage(ctx, businessId))).periodWhatsappMessages).toBe(0);
  });

  test("concurrent deliver calls send exactly once", async () => {
    const { t, businessId } = await setup();
    const a = await contact(t, businessId);
    const send = vi.spyOn(demoAdapter, "send");
    const result = await enqueue(t, { businessId, contactId: a, channel: "sms", body: "Hello", purpose: "marketing", source: { type: "api" } });
    if (!result.ok) throw new Error("expected ok");
    await Promise.all([1, 2, 3].map(() => t.action(internal.messaging.internal.deliver, { messageId: result.messageId })));
    expect(send).toHaveBeenCalledTimes(1);
    expect((await message(t, result.messageId)).status).toBe("sent");
  });

  test("statuses only move forward; read implies delivered; failed cannot follow delivered", async () => {
    const { t, businessId } = await setup();
    const a = await contact(t, businessId);
    vi.spyOn(Math, "random").mockReturnValue(0.99); // demo: delivered, never read, no reply
    const result = await enqueue(t, { businessId, contactId: a, channel: "sms", body: "Hi", purpose: "marketing", source: { type: "api" } });
    if (!result.ok) throw new Error("expected ok");
    await t.action(internal.messaging.internal.deliver, { messageId: result.messageId });
    const apply = (status: "delivered" | "read" | "failed") => t.mutation(internal.messaging.status.applyStatus, { messageId: result.messageId, status, failureReason: "provider_error" });
    expect(await apply("read")).toBe(true);
    expect(await apply("delivered")).toBe(false);
    expect(await apply("failed")).toBe(false);
    expect(await apply("read")).toBe(false);
    const read = await message(t, result.messageId);
    expect(read.status).toBe("read");
    expect(read.deliveredAt).toBeTypeOf("number");
    const types = (await t.run(ctx => ctx.db.query("events").collect())).map(event => event.type).filter(type => type.startsWith("message."));
    expect(types).toEqual(["message.sent", "message.delivered", "message.read"]);
    expect(await t.mutation(internal.messaging.status.applyStatus, { providerMessageId: read.providerMessageId!, status: "delivered" })).toBe(false);
  });

  test("retryable provider errors back off up to 3 attempts; ambiguous errors fail once", async () => {
    const { t, businessId } = await setup();
    gate.live = true;
    await addChannel(t, businessId, "whatsapp", "spy");
    const a = await contact(t, businessId);
    await openWindow(t, businessId, a);
    let calls = 0;
    spy.send = async () => (++calls < 3 ? { ok: false, retryable: true, reason: "provider_error", detail: "429" } : { ok: true, providerMessageId: "spy_1" });
    const first = await enqueue(t, { businessId, contactId: a, channel: "whatsapp", body: "Hi", purpose: "service", source: { type: "api" } });
    if (!first.ok) throw new Error("expected ok");
    await runScheduled(t);
    expect(await message(t, first.messageId)).toMatchObject({ status: "sent", attempts: 3, providerMessageId: "spy_1" });

    calls = 0;
    spy.send = async () => { calls++; return { ok: false, retryable: true, reason: "provider_error", detail: "429" }; };
    const second = await enqueue(t, { businessId, contactId: a, channel: "whatsapp", body: "Again", purpose: "service", source: { type: "api" } });
    if (!second.ok) throw new Error("expected ok");
    await runScheduled(t);
    expect(calls).toBe(3);
    expect(await message(t, second.messageId)).toMatchObject({ status: "failed", failureReason: "provider_error", attempts: 3 });

    calls = 0;
    spy.send = async () => { calls++; throw new Error("timeout"); };
    const third = await enqueue(t, { businessId, contactId: a, channel: "whatsapp", body: "Once", purpose: "service", source: { type: "api" } });
    if (!third.ok) throw new Error("expected ok");
    await runScheduled(t);
    expect(calls).toBe(1);
    expect(await message(t, third.messageId)).toMatchObject({ status: "failed", failureReason: "provider_error", failureDetail: "timeout", attempts: 1 });
  });

  test("live SMS sends debit credits and count usage; WhatsApp sends record cost", async () => {
    const { t, businessId } = await setup();
    gate.live = true;
    await addChannel(t, businessId, "sms", "spy");
    await addChannel(t, businessId, "whatsapp", "spy");
    spy.send = async () => ({ ok: true, providerMessageId: `spy_${Math.random()}` });
    await t.run(ctx => grantSmsCredits(ctx, { businessId, amount: 10 }));
    const a = await contact(t, businessId);
    await enqueue(t, { businessId, contactId: a, channel: "sms", body: "x".repeat(200), purpose: "marketing", source: { type: "api" } });
    await runScheduled(t);
    const usage = await t.run(ctx => readUsage(ctx, businessId));
    expect(usage).toMatchObject({ smsCreditBalance: 8, periodSmsSegments: 2 });
    const tpl = await t.run(ctx => ctx.db.insert("templates", {
      businessId, name: "Promo", category: "promo", channel: "whatsapp", language: "en", body: "Hi {{first_name}}", variables: ["first_name"],
      buttons: [], status: "approved", waCategory: "marketing", createdBy: "system", createdAt: 0, updatedAt: 0,
    }));
    const wa = await enqueue(t, { businessId, contactId: a, channel: "whatsapp", templateId: tpl, purpose: "marketing", source: { type: "api" } });
    if (!wa.ok) throw new Error("expected ok");
    await runScheduled(t);
    expect(await message(t, wa.messageId)).toMatchObject({ status: "sent", costMinor: 3, costCurrency: "USD", templateVars: { first_name: "Ama" }, kind: "template" });
    const [cost] = await t.run(ctx => readStats(ctx, { businessId, metric: "cost", dim: "channel:whatsapp", fromDay: "2026-11-25", toDay: "2026-11-25" }));
    expect(cost.sum).toBe(3);
    expect(await t.run(ctx => readEntityStats(ctx, "template", tpl))).toEqual({ sent: 1 });
  });

  test("blocked campaign sends are stored as failed; blocked agent sends are not stored", async () => {
    const { t, owner, businessId } = await setup();
    const a = await contact(t, businessId, { consent: { status: "unknown" } });
    const campaignId = await t.run(ctx => ctx.db.insert("campaigns", {
      businessId, name: "Promo", goal: "promo", status: "running", builderStep: 6, audience: { type: "contacts" }, channelStrategy: "sms_only",
      fallbackAfterMinutes: 0, message: { body: "Hi", variableDefaults: {} }, confirmations: { consent: true, smsOptOut: true },
      creditsReserved: 0, createdBy: owner.id, createdAt: 0, updatedAt: 0,
    }));
    const blocked = await enqueue(t, { businessId, contactId: a, channel: "sms", body: "Sale!", purpose: "marketing", source: { type: "campaign", campaignId } });
    expect(blocked).toMatchObject({ ok: false, reason: "no_consent" });
    if (blocked.ok || !blocked.messageId) throw new Error("expected stored failure");
    expect(await message(t, blocked.messageId)).toMatchObject({ status: "failed", failureReason: "no_consent", campaignId });
    const conversation = await t.run(ctx => ctx.db.query("conversations").first());
    expect(conversation?.lastMessagePreview).toBe("");
    expect(await enqueue(t, { businessId, contactId: a, channel: "sms", body: "Sale!", purpose: "marketing", source: { type: "agent", userId: owner.id } }))
      .toEqual({ ok: false, reason: "no_consent" });
    expect(await t.run(ctx => ctx.db.query("messages").collect())).toHaveLength(1);
  });

  test("cancelling a campaign stops its queued messages before they reach the provider", async () => {
    const { t, owner, businessId } = await setup();
    const a = await contact(t, businessId);
    const send = vi.spyOn(demoAdapter, "send");
    const campaignId = await t.run(ctx => ctx.db.insert("campaigns", {
      businessId, name: "Promo", goal: "promo", status: "running", builderStep: 6, audience: { type: "contacts" }, channelStrategy: "sms_only",
      fallbackAfterMinutes: 0, message: { body: "Hi", variableDefaults: {} }, confirmations: { consent: true, smsOptOut: true },
      creditsReserved: 0, createdBy: owner.id, createdAt: 0, updatedAt: 0,
    }));
    const result = await enqueue(t, { businessId, contactId: a, channel: "sms", body: "Hi", purpose: "marketing", source: { type: "campaign", campaignId } });
    if (!result.ok) throw new Error("expected ok");
    await t.run(ctx => ctx.db.patch(campaignId, { status: "cancelled" }));
    await runScheduled(t);
    expect(send).not.toHaveBeenCalled();
    expect(await message(t, result.messageId)).toMatchObject({ status: "failed", failureReason: "cancelled" });
  });

  test("quiet hours: a marketing message is stored with scheduledFor and delivered at the window start", async () => {
    const { t, businessId } = await setup();
    const a = await contact(t, businessId);
    vi.setSystemTime(Date.parse("2026-11-25T22:00:00Z"));
    const result = await enqueue(t, { businessId, contactId: a, channel: "sms", body: "Morning deal", purpose: "marketing", source: { type: "api" } });
    expect(result).toMatchObject({ ok: true, deferredUntil: Date.parse("2026-11-26T08:00:00Z") });
    if (!result.ok) return;
    expect(await message(t, result.messageId)).toMatchObject({ status: "queued", scheduledFor: Date.parse("2026-11-26T08:00:00Z") });
    await runScheduled(t);
    const sent = await message(t, result.messageId);
    expect(sent.sentAt).toBeGreaterThanOrEqual(Date.parse("2026-11-26T08:00:00Z"));
  });

  test("retry mutation: permission-checked, re-validates and requeues", async () => {
    const { t, owner, businessId } = await setup();
    gate.live = true;
    await addChannel(t, businessId, "whatsapp", "spy");
    const a = await contact(t, businessId);
    await openWindow(t, businessId, a);
    spy.send = async () => ({ ok: false, retryable: false, reason: "provider_error", detail: "500" });
    const result = await enqueue(t, { businessId, contactId: a, channel: "whatsapp", body: "Hi", purpose: "service", source: { type: "api" } });
    if (!result.ok) throw new Error("expected ok");
    await runScheduled(t);
    const stranger = await createUser(t, "stranger@example.com");
    const analyst = await createUser(t, "analyst@example.com");
    await addMember(t, businessId, analyst, "analyst");
    await expectAppError(stranger.as.mutation(api.messaging.mutations.retry, { businessId, messageId: result.messageId }), "NOT_FOUND");
    await expectAppError(analyst.as.mutation(api.messaging.mutations.retry, { businessId, messageId: result.messageId }), "FORBIDDEN");
    spy.send = async () => ({ ok: true, providerMessageId: "spy_ok" });
    await owner.as.mutation(api.messaging.mutations.retry, { businessId, messageId: result.messageId });
    await runScheduled(t);
    expect(await message(t, result.messageId)).toMatchObject({ status: "sent", providerMessageId: "spy_ok" });
    await expectAppError(owner.as.mutation(api.messaging.mutations.retry, { businessId, messageId: result.messageId }), "CONFLICT");
  });
});

describe("inbound pipeline", () => {
  test("STOP opts the contact out in the same transaction and sends one confirmation", async () => {
    const { t, owner, businessId } = await setup();
    const a = await contact(t, businessId);
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const result = await owner.as.mutation(api.channels.mutations.simulateInbound, { businessId, contactId: a, body: "  stop ", channelType: "whatsapp" });
    const c = await t.run(ctx => ctx.db.get(a));
    expect(c?.optOut.whatsapp).toBeTypeOf("number");
    expect(await t.run(ctx => ctx.db.query("suppressions").collect())).toMatchObject([{ channel: "whatsapp", reason: "keyword", sourceMessageId: result.messageId }]);
    const outbound = (await t.run(ctx => ctx.db.query("messages").collect())).filter(m => m.direction === "outbound");
    expect(outbound).toMatchObject([{ sourceType: "system", purpose: "service", status: "queued" }]);
    expect(outbound[0].body).toContain("unsubscribed from owner's business");
    await runScheduled(t);
    expect((await message(t, outbound[0]._id)).status).toBe("delivered");
    const blocked = await enqueue(t, { businessId, contactId: a, channel: "whatsapp", body: "Promo", purpose: "marketing", source: { type: "api" } });
    expect(blocked).toEqual({ ok: false, reason: "opted_out" });
    expect(isOptOutKeyword("Stop please", ["STOP"])).toBe(false);
  });

  test("a new conversation is one enquiry; duplicate provider events are ignored", async () => {
    const { t, smsChannelId } = await setup();
    const receive = (body: string, eventId: string) => t.mutation(internal.messaging.inbound.receive, { channelId: smsChannelId, from: "+233241234567", body, eventId });
    const first = await receive("Hi, do you open on Sunday?", "e1");
    expect(first).toMatchObject({ status: "received", optedOut: false });
    expect(await receive("Hi, do you open on Sunday?", "e1")).toEqual({ status: "duplicate" });
    await receive("Also, price for braids?", "e2");
    const events = await t.run(ctx => ctx.db.query("events").collect());
    expect(events.filter(event => event.type === "enquiry.created")).toHaveLength(1);
    // One "new enquiry" notification for the owner (the only inbox.manage member).
    expect(await t.run(ctx => ctx.db.query("notifications").collect())).toMatchObject([{ type: "enquiry.new", title: "New enquiry from +••••••••4567" }]);
    expect(events.filter(event => event.type === "message.inbound")).toHaveLength(2);
    const c = await t.run(ctx => ctx.db.query("contacts").first());
    expect(c).toMatchObject({ source: "inbound", sms: "yes", lifecycleStage: "new_lead", phone: "+233241234567" });
    const conversation = await t.run(ctx => ctx.db.query("conversations").first());
    expect(conversation).toMatchObject({ unreadCount: 2, needsReply: true, assigneeUserId: null });
    expect(await t.mutation(internal.messaging.inbound.receive, { channelId: smsChannelId, from: "12", body: "x" })).toEqual({ status: "ignored", reason: "invalid_number" });
  });

  test("capture-link markers set source, tags and link, and are stripped from the text", async () => {
    const { t, owner, businessId, whatsappChannelId } = await setup();
    const tagId = await t.run(ctx => ctx.db.insert("tags", { businessId, name: "Counter QR", color: "orange", contactCount: 0, createdAt: 0 }));
    const linkId = await t.run(ctx => ctx.db.insert("captureLinks", {
      businessId, kind: "qr", name: "Store counter", code: "abcd2345", refToken: "REF-7KQ2M", channelId: whatsappChannelId, destination: "whatsapp",
      openingMessage: "Hi! I'd like to book", tagIds: [tagId], assigneeUserId: null, createdBy: owner.id, createdAt: 0,
    }));
    const result = await owner.as.mutation(api.channels.mutations.simulateInbound, {
      businessId, phone: "0241234567", body: "Hi! I'd like to book", channelType: "whatsapp", refToken: "REF-7KQ2M",
    });
    const c = await t.run(ctx => ctx.db.get(result.contactId));
    expect(c).toMatchObject({ source: "qr", sourceDetail: linkId, tagIds: [tagId], whatsapp: "yes" });
    expect((await message(t, result.messageId)).body).toBe("Hi! I'd like to book");
    expect((await t.run(ctx => ctx.db.get(result.conversationId)))?.sourceCaptureLinkId).toBe(linkId);
    expect(await t.run(ctx => readEntityStats(ctx, "captureLink", linkId))).toEqual({ messages: 1, leads: 1 });
    const enquiry = (await t.run(ctx => ctx.db.query("events").collect())).find(event => event.type === "enquiry.created");
    expect(enquiry).toMatchObject({ source: "qr", captureLinkId: linkId, summary: 'New lead from Store counter: "Hi! I\'d like to book"' });
    expect(stripRefToken("Hello (ref REF-ABCDE) thanks", "REF-ABCDE")).toBe("Hello thanks");
  });

  test("replies are attributed to the latest campaign message; sample contacts get simulated replies", async () => {
    const { t, owner, businessId } = await setup();
    const a = await contact(t, businessId, { isSample: true });
    const campaignId = await t.run(ctx => ctx.db.insert("campaigns", {
      businessId, name: "Rainy Day Promo", goal: "promo", status: "running", builderStep: 6, audience: { type: "contacts" }, channelStrategy: "sms_only",
      fallbackAfterMinutes: 0, message: { body: "Hi", variableDefaults: {} }, confirmations: { consent: true, smsOptOut: true },
      creditsReserved: 0, createdBy: owner.id, createdAt: 0, updatedAt: 0,
    }));
    await t.run(ctx => ctx.db.insert("campaignRecipients", { businessId, campaignId, contactId: a, phone: "+233241234567", status: "pending", updatedAt: 0 }));
    // delivered (0.1 ≥ 0.05), no read on SMS, reply (0.1 < 0.2), not STOP (0.1 ≥ 0.1).
    vi.spyOn(Math, "random").mockReturnValue(0.1);
    const result = await enqueue(t, { businessId, contactId: a, channel: "sms", body: "Rainy day? 20% off today", purpose: "marketing", source: { type: "campaign", campaignId } });
    if (!result.ok) throw new Error("expected ok");
    await t.run(async ctx => {
      const recipient = (await ctx.db.query("campaignRecipients").first())!;
      await ctx.db.patch(recipient._id, { status: "queued", messageId: result.messageId });
    });
    await runScheduled(t);
    const recipient = await t.run(ctx => ctx.db.query("campaignRecipients").first());
    expect(recipient).toMatchObject({ status: "delivered" });
    expect(recipient?.repliedAt).toBeTypeOf("number");
    expect(await t.run(ctx => readEntityStats(ctx, "campaign", campaignId))).toMatchObject({ sent: 1, delivered: 1, replies: 1 });
    const inbound = await t.run(ctx => ctx.db.query("events").withIndex("by_business_type_time", q => q.eq("businessId", businessId).eq("type", "message.inbound")).collect());
    expect(inbound).toMatchObject([{ campaignId, summary: "Ama replied to Rainy Day Promo.", showInFeed: true }]);
    const [replies] = await t.run(ctx => readStats(ctx, { businessId, metric: "replies", dim: `campaign:${campaignId}`, fromDay: "2026-11-25", toDay: "2026-11-25" }));
    expect(replies.count).toBe(1);
  });

  test("simulateInbound is member-, permission- and demo-only", async () => {
    const { t, businessId, smsChannelId } = await setup();
    const stranger = await createUser(t, "stranger@example.com");
    const analyst = await createUser(t, "analyst@example.com");
    const agent = await createUser(t, "agent@example.com");
    await addMember(t, businessId, analyst, "analyst");
    await addMember(t, businessId, agent, "agent");
    const args = { businessId, phone: "0241234567", body: "Hello", channelType: "sms" as const };
    await expectAppError(stranger.as.mutation(api.channels.mutations.simulateInbound, args), "NOT_FOUND");
    await expectAppError(analyst.as.mutation(api.channels.mutations.simulateInbound, args), "FORBIDDEN");
    await expect(agent.as.mutation(api.channels.mutations.simulateInbound, args)).resolves.toBeTruthy();
    await expectAppError(agent.as.mutation(api.channels.mutations.simulateInbound, { ...args, phone: "12" }), "VALIDATION");
    await t.run(ctx => ctx.db.patch(smsChannelId, { provider: "sms:test" }));
    await expectAppError(agent.as.mutation(api.channels.mutations.simulateInbound, args), "CHANNEL_NOT_READY");
  });
});

describe("demo channels", () => {
  test("ensureDemoChannels is idempotent and only defaults when nothing else is", async () => {
    const t = setupConvex();
    const owner = await createUser(t, "owner@example.com");
    const { businessId } = await createWorkspace(t, owner);
    await t.run(async ctx => {
      for (const channel of await ctx.db.query("channels").collect()) await ctx.db.delete(channel._id);
      await ctx.db.insert("channels", {
        businessId, type: "sms", provider: "sms:test", status: "connected", setupStep: 5, displayName: "SHOP",
        capabilities: { twoWay: false, media: false, templates: false }, isDefault: true, createdAt: 0, updatedAt: 0,
      });
    });
    const first = await t.run(ctx => ensureDemoChannels(ctx, businessId));
    const second = await t.run(ctx => ensureDemoChannels(ctx, businessId));
    expect(second).toEqual(first);
    const channels = await t.run(ctx => ctx.db.query("channels").collect());
    expect(channels).toHaveLength(3);
    expect(channels.find(channel => channel._id === first.whatsapp)).toMatchObject({ provider: "demo", status: "connected", isDefault: true, displayName: "Culio Demo" });
    expect(channels.find(channel => channel._id === first.sms)).toMatchObject({ provider: "demo", isDefault: false, displayName: "CULIO" });
  });

  test("demo planners cover failure, read, reply, STOP and template decisions", () => {
    const sequence = (...values: number[]) => () => values.shift() ?? 0;
    expect(planDemoDelivery("sms", sequence(0.01, 0.5))).toMatchObject({ outcome: "failed", reason: "invalid_number" });
    expect(planDemoDelivery("sms", sequence(0.5, 0.5))).toEqual({ outcome: "delivered", deliveredAfterMs: 3_500 });
    const wa = planDemoDelivery("whatsapp", sequence(0.5, 0, 0.1, 1));
    expect(wa).toMatchObject({ outcome: "delivered", deliveredAfterMs: 2_000 });
    expect(planDemoReply("promo", sequence(0.5))).toBeNull();
    expect(planDemoReply("promo", sequence(0.1, 0, 0.05))).toEqual({ afterMs: 10_000, body: "STOP" });
    expect(planDemoReply("winback", sequence(0.1, 1, 0.5, 0))?.body).toMatch(/remembering/);
    expect(demoTemplateDecision("We GUARANTEE results")).toMatchObject({ status: "rejected" });
    expect(demoTemplateDecision("Hi {{first_name}}")).toEqual({ status: "approved" });
  });
});
