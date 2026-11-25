import { expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { recordEvent, type EventInput } from "../convex/core/events";
import { addDays, dayKey, MINUTE, startOfDay } from "../convex/lib/time";
import { receiveInbound } from "../convex/messaging/inbound";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex } from "./helpers/workspace";

test("overview matches an independent recount across local midnight, channel, branch, and equal prior periods", async () => {
  vi.stubEnv("BILLING_DEV_CONTROLS", "true");
  vi.stubEnv("BACHS_ENVIRONMENT", "sandbox");
  vi.stubEnv("CONVEX_CLOUD_URL", "https://tremendous-corgi-22.convex.cloud");
  vi.stubEnv("CULIO_DEV_PLAN", "pro");
  try {
    const t = setupConvex();
    const owner = await createUser(t, "analytics-owner@example.invalid");
    const analyst = await createUser(t, "analytics-analyst@example.invalid");
    const agent = await createUser(t, "analytics-agent@example.invalid");
    const other = await createUser(t, "analytics-outsider@example.invalid");
    const zone = "America/Los_Angeles";
    const { businessId, branchId, smsChannelId } = await createWorkspace(t, owner, { businessOverrides: { timezone: zone } });
    await addMember(t, businessId, analyst, "analyst");
    await addMember(t, businessId, agent, "agent");
    const foreign = await createWorkspace(t, other);
    const contactId = await owner.as.mutation(api.contacts.mutations.create, { businessId, fields: { branchId }, phone: "+12025550102" });
    const day = addDays(dayKey(Date.now(), zone), -2);
    const midnight = startOfDay(day, zone);
    const timed = (type: EventInput["type"], channel: "sms" | "whatsapp", delta: number, extra: Partial<EventInput> = {}): EventInput => ({
      businessId, contactId, at: midnight + delta * MINUTE, type, channel, summary: type, ...extra,
    });
    const events = [
      timed("message.sent", "sms", -1),
      timed("message.sent", "sms", 0), timed("message.sent", "sms", 1),
      timed("message.sent", "whatsapp", 2),
      timed("message.delivered", "sms", 2), timed("message.delivered", "whatsapp", 3),
      timed("message.inbound", "sms", 4, { metadata: { isReply: true } }),
      timed("message.inbound", "whatsapp", 4, { metadata: { isReply: false } }),
      timed("conversion.recorded", "sms", 5, { metadata: { conversionType: "booking", reactivation: true } }),
      timed("conversion.recorded", "whatsapp", 5, { metadata: { conversionType: "sale" } }),
      timed("conversation.first_response", "sms", 7, { value: 2 * MINUTE }),
      timed("conversation.first_response", "sms", 8, { value: 6 * MINUTE }),
      timed("contact.created", "sms", 9, { metadata: { lifecycleStage: "new_lead" } }),
      timed("contact.opted_out", "sms", 10),
    ];
    await t.run(async ctx => {
      for (const event of events) await recordEvent(ctx, event);
      await recordEvent(ctx, timed("message.sent", "sms", 0, { businessId: foreign.businessId, contactId: undefined }));
    });
    const args = { businessId, fromDay: day, toDay: day, branchId, channel: "sms" as const, compare: true };
    const query = api.analytics.queries.overview;
    await expectAppError(agent.as.query(query, args), "FORBIDDEN");
    await expectAppError(other.as.query(query, args), "NOT_FOUND");
    await expectAppError(analyst.as.query(query, { ...args, branchId: foreign.branchId }), "NOT_FOUND");
    await expectAppError(analyst.as.query(query, { ...args, fromDay: addDays(day, -91) }), "VALIDATION");
    const result = await analyst.as.query(query, args);
    const sms = events.filter(event => event.channel === "sms" && event.at! >= midnight);
    const count = (type: EventInput["type"]) => sms.filter(event => event.type === type).length;
    expect(result.current.totals).toEqual({
      sent: count("message.sent"), delivered: count("message.delivered"),
      replies: sms.filter(event => event.type === "message.inbound" && event.metadata?.isReply).length,
      conversions: count("conversion.recorded"), leads: count("contact.created"),
      reactivated: sms.filter(event => event.metadata?.reactivation).length,
      bookings: sms.filter(event => event.metadata?.conversionType === "booking").length, optOuts: count("contact.opted_out"),
      responses: count("conversation.first_response"),
      responseTimeMs: sms.filter(event => event.type === "conversation.first_response").reduce((sum, event) => sum + event.value!, 0),
    });
    expect(result.current.trend).toEqual([{ day, sent: 2, delivered: 1, replies: 1, conversions: 1 }]);
    expect(result.previous?.trend).toEqual([{ day: addDays(day, -1), sent: 1, delivered: 0, replies: 0, conversions: 0 }]);
    const today = dayKey(Date.now(), zone);
    const inboundScope = { businessId, fromDay: today, toDay: today, channel: "sms" as const };
    const before = await analyst.as.query(query, inboundScope);
    await t.run(ctx => receiveInbound(ctx, { channelId: smsChannelId, from: "+12025550104", body: "Can I book an appointment?" }));
    const after = await analyst.as.query(query, inboundScope);
    expect(after.current.totals.leads).toBe(before.current.totals.leads + 1);
  } finally { vi.unstubAllEnvs(); }
});

test("campaign activity uses date-scoped rollups, including late replies, filter breakdowns and export gates", async () => {
  const t = setupConvex();
  const owner = await createUser(t, "campaign-report-owner@example.invalid");
  const { businessId, branchId } = await createWorkspace(t, owner);
  const { businessId: foreignId } = await createWorkspace(t, owner);
  const day = addDays(dayKey(Date.now(), "Africa/Accra"), -1);
  const at = startOfDay(day, "Africa/Accra") + MINUTE;
  const launchedAt = startOfDay(addDays(day, -3), "Africa/Accra");
  const contactId = await owner.as.mutation(api.contacts.mutations.create, { businessId, fields: { branchId }, phone: "+12025550103" });
  const campaignId = await t.run(async ctx => {
    const seed = {
      name: "Campaign report fixture", goal: "promo" as const, status: "completed" as const, builderStep: 5,
      audience: { type: "contacts" as const, contactCount: 50 }, channelStrategy: "whatsapp_then_sms" as const,
      fallbackAfterMinutes: 120, message: { body: "Demo", variableDefaults: {} }, confirmations: { consent: true, smsOptOut: true },
      creditsReserved: 0, createdBy: owner.id, createdAt: launchedAt, launchedAt, updatedAt: at,
    };
    await ctx.db.insert("campaigns", { ...seed, businessId: foreignId });
    const id = await ctx.db.insert("campaigns", { ...seed, businessId });
    for (const event of [
      { type: "message.sent", at: launchedAt, channel: "sms" },
      { type: "message.sent", channel: "sms" }, { type: "message.sent", channel: "whatsapp", value: 25 },
      { type: "message.delivered", channel: "sms" }, { type: "message.delivered", channel: "whatsapp" },
      { type: "message.inbound", channel: "sms", metadata: { isReply: true } },
      { type: "conversion.recorded", channel: "whatsapp", metadata: { conversionType: "quote" } },
      { type: "contact.opted_out", channel: "sms" },
    ] as Partial<EventInput>[]) await recordEvent(ctx, {
      at, businessId, contactId, campaignId: id, type: "message.sent", summary: "Fixture", ...event,
    });
    return id;
  });
  const scope = { businessId, fromDay: day, toDay: day, compare: true };
  const paginationOpts = { numItems: 8, cursor: null };
  expect(await owner.as.query(api.analytics.queries.campaigns, scope)).toEqual({
    current: [{ day, sent: 2, delivered: 2, replies: 1, conversions: 1 }],
    previous: [{ day: addDays(day, -1), sent: 0, delivered: 0, replies: 0, conversions: 0 }],
  });
  const report = api.analytics.queries.campaignReport;
  expect((await owner.as.query(report, { ...scope, paginationOpts })).page).toEqual([
    expect.objectContaining({ id: campaignId, audience: 50, sent: 2, delivered: 2, replies: 1, conversions: 1, optOuts: 1, costMinor: 25 }),
  ]);
  expect((await owner.as.query(report, { ...scope, paginationOpts, channel: "sms" })).page).toEqual([
    expect.objectContaining({ id: campaignId, sent: 1, delivered: 1, replies: 1, conversions: 0, optOuts: 1, costMinor: null }),
  ]);
  await expectAppError(owner.as.query(report, { ...scope, paginationOpts, branchId }), "PLAN_LIMIT");
  await expectAppError(owner.as.query(api.analytics.queries.campaignExport, { ...scope, paginationOpts }), "PLAN_LIMIT");
  vi.stubEnv("BILLING_DEV_CONTROLS", "true");
  vi.stubEnv("BACHS_ENVIRONMENT", "sandbox");
  vi.stubEnv("CONVEX_CLOUD_URL", "https://tremendous-corgi-22.convex.cloud");
  vi.stubEnv("CULIO_DEV_PLAN", "pro");
  try {
    const args = { ...scope, branchId, channel: "whatsapp" as const, paginationOpts };
    const exported = await owner.as.query(api.analytics.queries.campaignExport, args);
    expect(exported.page).toEqual([expect.objectContaining({ id: campaignId, sent: 1, delivered: 1, conversions: 1, costMinor: 25 })]);
    expect(exported.isDone).toBe(true);
  } finally { vi.unstubAllEnvs(); }
});
