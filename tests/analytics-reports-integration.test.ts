import { expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { recordSegmentSize } from "../convex/analytics/snapshots";
import { bumpEntityStat, bumpStat, recordEvent } from "../convex/core/events";
import { addDays, dayKey, HOUR, startOfDay } from "../convex/lib/time";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex } from "./helpers/workspace";

const scopes = ["inbox", "lead-sources", "automations", "segments", "revenue", "costs"] as const;
const report = api.analytics.reports.report;

test("report gates enforce membership, role and the standard and advanced plans", async () => {
  const t = setupConvex();
  const owner = await createUser(t, "more-analytics-owner@example.invalid");
  const agent = await createUser(t, "more-analytics-agent@example.invalid");
  const other = await createUser(t, "more-analytics-other@example.invalid");
  const { businessId } = await createWorkspace(t, owner);
  await addMember(t, businessId, agent, "agent");
  const day = dayKey(Date.now(), "Africa/Accra");
  const base = { businessId, fromDay: day, toDay: day };
  await expectAppError(agent.as.query(report, { ...base, section: "inbox" }), "FORBIDDEN");
  await expectAppError(other.as.query(report, { ...base, section: "revenue" }), "NOT_FOUND");
  for (const section of scopes.slice(3)) await expectAppError(owner.as.query(report, { ...base, section }), "PLAN_LIMIT");
  vi.stubEnv("BILLING_DEV_CONTROLS", "true");
  vi.stubEnv("BACHS_ENVIRONMENT", "sandbox");
  vi.stubEnv("CONVEX_CLOUD_URL", "https://tremendous-corgi-22.convex.cloud");
  vi.stubEnv("CULIO_DEV_PLAN", "starter");
  try {
    for (const section of scopes.slice(0, 3)) await expectAppError(owner.as.query(report, { ...base, section }), "PLAN_LIMIT");
  } finally { vi.unstubAllEnvs(); }
  await t.run(ctx => ctx.db.insert("billing", {
    userId: owner.id, plan: "culio", status: "active", currentPeriodEnd: Date.now() + HOUR,
    cancelAtPeriodEnd: false, eventCreatedAt: 0, updatedAt: Date.now(),
  }));
  expect((await owner.as.query(report, { ...base, section: "inbox" })).current.metrics).toEqual(expect.arrayContaining([
    expect.objectContaining({ label: "New conversations", value: 0 }),
  ]));
  await expectAppError(owner.as.query(report, { ...base, section: "costs" }), "PLAN_LIMIT");
});

test("all six reports read recorded activity, keep currency separate, and scope detail rows", async () => {
  vi.stubEnv("BILLING_DEV_CONTROLS", "true");
  vi.stubEnv("BACHS_ENVIRONMENT", "sandbox");
  vi.stubEnv("CONVEX_CLOUD_URL", "https://tremendous-corgi-22.convex.cloud");
  vi.stubEnv("CULIO_DEV_PLAN", "pro");
  try {
    const t = setupConvex();
    const owner = await createUser(t, "more-analytics-pro@example.invalid");
    const { businessId, branchId } = await createWorkspace(t, owner);
    const day = dayKey(Date.now(), "Africa/Accra");
    const start = startOfDay(day, "Africa/Accra");
    const contactId = await owner.as.mutation(api.contacts.mutations.create, {
      businessId, phone: "+12025550112", fields: { firstName: "Analytics fixture", leadTemperature: "hot", branchId },
    });
    const conversationId = await owner.as.mutation(api.inbox.mutations.startConversation, { businessId, contactId, channel: "sms" });
    const { automationId, segmentId } = await t.run(async ctx => {
      const segmentId = await ctx.db.insert("segments", {
        businessId, name: "Test segment", type: "static", rules: { match: "all", include: [], exclude: [] }, contactCount: 10,
        countStatus: "fresh", createdBy: owner.id, createdAt: start, updatedAt: start,
      });
      const automationId = await ctx.db.insert("automations", {
        businessId, name: "Test automation", category: "test", status: "active", triggerType: "manual_enrollment", triggerConfig: {},
        graph: { nodes: [{ id: "start", type: "trigger", position: { x: 0, y: 0 }, config: {} }], edges: [] }, version: 1,
        settings: { reentry: "never", respectQuietHours: true }, createdBy: owner.id, createdAt: start, updatedAt: start,
      });
      await ctx.db.patch(conversationId, { needsReply: true, assigneeUserId: owner.id });
      const fixture = { businessId, contactId, at: start, channel: "sms" as const, summary: "Analytics fixture" };
      await recordEvent(ctx, { ...fixture, type: "automation.entered", automationId });
      await recordEvent(ctx, { ...fixture, type: "automation.completed", automationId });
      await recordEvent(ctx, { ...fixture, type: "conversation.closed", value: 2 * HOUR });
      await recordEvent(ctx, { ...fixture, type: "conversion.recorded", value: 3500, source: "qr",
        automationId, metadata: { currency: "GHS", conversionType: "booking", assigneeUserId: owner.id, segmentId } });
      await recordEvent(ctx, { ...fixture, type: "conversion.recorded", value: 5, source: "qr",
        automationId, metadata: { currency: "USD", conversionType: "quote", assigneeUserId: owner.id, segmentId } });
      await ctx.db.insert("conversions", {
        businessId, contactId, branchId, channel: "sms", type: "booking", at: start,
        valueMinor: 3500, currency: "GHS", reactivation: false, assigneeUserId: owner.id, markedBy: owner.id,
      });
      await ctx.db.insert("conversions", {
        businessId, contactId, branchId, channel: "whatsapp", type: "quote", at: start,
        valueMinor: 5, currency: "USD", reactivation: false, assigneeUserId: owner.id, markedBy: owner.id,
      });
      await bumpStat(ctx, { businessId, metric: "leads_new", dims: ["source:qr", "channel:sms", "channel:sms|source:qr"], day });
      await bumpStat(ctx, { businessId, metric: "sms_credits_used", dims: ["channel:sms"], sum: 3, day });
      await bumpStat(ctx, { businessId, metric: "messages_delivered", dims: ["segment:" + segmentId], count: 4, day });
      await bumpStat(ctx, { businessId, metric: "replies", dims: ["segment:" + segmentId], count: 2, day });
      await bumpEntityStat(ctx, { businessId, entityType: "automation", entityId: automationId, counts: { entered: 4, "node:start": 2, "node_dropoff:start": 1 } });
      await recordSegmentSize(ctx, businessId, segmentId, 6, start - 24 * HOUR);
      await recordSegmentSize(ctx, businessId, segmentId, 9, start);
      await recordSegmentSize(ctx, businessId, segmentId, 10, start + 1);
      return { automationId, segmentId };
    });
    const base = { businessId, fromDay: addDays(day, -1), toDay: day, compare: true };
    const data = await Promise.all(scopes.map(section => owner.as.query(report, { ...base, section })));
    const value = (index: number, label: string) => data[index].current.metrics.find(row => row.label === label)?.value;
    expect(value(0, "New conversations")).toBe(1);
    expect(value(0, "Hot leads waiting")).toBe(1);
    expect(value(0, "Average resolution time")).toBe(2 * HOUR);
    expect(data[1].current.tables[0].rows.some(row => row.cells[0] === "QR code" && row.cells[1] === 1)).toBe(true);
    expect(value(2, "Entered")).toBe(1);
    expect(data[2].previous?.metrics[0].value).toBe(0);
    expect(data[3].current.tables[0].rows[0].cells).toContain(50);
    expect(value(4, "Recorded conversion value")).toBe(3500);
    expect(value(5, "SMS credits used")).toBe(3);
    const log = await owner.as.query(api.analytics.reports.conversions, {
      ...base, branchId, channel: "sms", paginationOpts: { cursor: null, numItems: 2 },
    });
    expect(log.page).toEqual([expect.objectContaining({ valueMinor: 3500, currency: "GHS" })]);
    expect((await owner.as.query(api.analytics.reports.segmentSize, { ...base, segmentId })).current.points.map(row => row.value)).toEqual([6, 10]);
    expect((await owner.as.query(api.analytics.reports.stepBreakdown, { ...base, automationId })).rows[0].cells).toEqual(["Trigger", "start", 2, 1, 50]);
  } finally { vi.unstubAllEnvs(); }
});
