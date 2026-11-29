import { expect, test } from "vitest";
import { api } from "../convex/_generated/api";
import { seedDemo as seedCampaigns } from "../convex/campaigns/lib";
import { bumpStat, recordEvent } from "../convex/core/events";
import { addDays, dayKey, MINUTE } from "../convex/lib/time";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex } from "./helpers/workspace";

async function setup() {
  const t = setupConvex();
  const owner = await createUser(t, "home-owner@example.invalid");
  const analyst = await createUser(t, "home-analyst@example.invalid");
  const agent = await createUser(t, "home-agent@example.invalid");
  const { businessId, branchId } = await createWorkspace(t, owner);
  await addMember(t, businessId, analyst, "analyst");
  await addMember(t, businessId, agent, "agent");
  const to = dayKey(Date.now(), "Africa/Accra");
  return { t, owner, analyst, agent, businessId, branchId, args: { businessId, from: to, to } };
}

test("Home cards use equal periods, channel and branch scope, and update after a reply", async () => {
  const { t, owner, agent, businessId, branchId, args } = await setup();
  const contactId = await owner.as.mutation(api.contacts.mutations.create, {
    businessId, phone: "+12025550191", fields: { firstName: "Ama", branchId },
    consent: { status: "granted", source: "manual" },
  });
  const { conversationId } = await owner.as.mutation(api.channels.mutations.simulateInbound, {
    businessId, contactId, channelType: "sms", body: "Can I book a consultation?",
  });
  await t.run(async ctx => {
    await bumpStat(ctx, { businessId, day: addDays(args.from, -1), metric: "replies", dims: ["channel:sms"], count: 4 });
    await bumpStat(ctx, { businessId, day: args.from, metric: "campaigns_sent", dims: ["channel:whatsapp_then_sms"], count: 2 });
  });
  const before = await owner.as.query(api.home.queries.summary, args);
  expect(before.find(card => card.metric === "replies")).toMatchObject({ current: 0, prior: 4 });
  const response = await owner.as.mutation(api.inbox.mutations.sendMessage, { businessId, conversationId, channel: "sms", body: "We have a slot at ten." });
  await t.run(ctx => ctx.db.patch(response.messageId, { status: "sent", sentAt: Date.now() }));
  await owner.as.mutation(api.channels.mutations.simulateInbound, {
    businessId, contactId, channelType: "sms", body: "Please book it.",
  });
  await owner.as.mutation(api.inbox.mutations.markConverted, { businessId, conversationId, type: "booking", valueMinor: 12_345 });
  const after = await owner.as.query(api.home.queries.summary, args);
  expect(after).toEqual(expect.arrayContaining([
    expect.objectContaining({ metric: "replies", current: 1, prior: 4, sms: 1, whatsapp: 0 }),
    expect.objectContaining({ metric: "campaigns_sent", current: 2, sms: 0, whatsapp: 2 }),
    expect.objectContaining({ metric: "revenue", current: 12_345, sms: 12_345, whatsapp: 0 }),
  ]));
  expect(await owner.as.query(api.home.queries.grossVolume, args)).toMatchObject({ currentMinor: 12_345, hasData: true });
  const scoped = await owner.as.query(api.home.queries.summary, { ...args, branchId, channel: "sms" });
  expect(scoped.find(card => card.metric === "replies")).toMatchObject({ current: 1, prior: 0 });
  expect(scoped.find(card => card.metric === "revenue")?.current).toBe(12_345);
  expect((await owner.as.query(api.home.queries.summary, { ...args, channel: "whatsapp" })).find(card => card.metric === "replies")?.current).toBe(0);
  await expectAppError(agent.as.query(api.home.queries.summary, args), "FORBIDDEN");
  await expectAppError(owner.as.query(api.home.queries.summary, { ...args, from: addDays(args.to, -90) }), "VALIDATION");
}, 15_000);

test("Gross volume uses workspace-currency rollups and distinguishes zero amounts from missing data", async () => {
  const { t, owner, analyst, agent, businessId, args } = await setup();
  const from = addDays(args.to, -3);
  const middle = addDays(args.to, -2);
  const to = addDays(args.to, -1);
  const range = { businessId, from, to };
  const other = await createWorkspace(t, owner);

  expect(await analyst.as.query(api.home.queries.grossVolume, range)).toEqual({
    currency: "GHS",
    points: [from, middle, to].map(day => ({ day, valueMinor: 0 })),
    currentMinor: 0, previousMinor: 0, hasData: false, hasPreviousData: false,
  });

  await t.run(async ctx => {
    for (const [day, currency, sum] of [
      [from, "GHS", 12_345],
      [to, "GHS", 0],
      [to, "USD", 999_999],
      [middle, undefined, 999_999],
      [addDays(from, -3), "GHS", 2_000],
      [addDays(from, -1), "GHS", 3_000],
      [addDays(from, -4), "GHS", 999_999],
    ] as const) {
      await bumpStat(ctx, { businessId, day, metric: "revenue", dims: currency ? [`currency:${currency}`] : [], sum });
    }
    await bumpStat(ctx, { businessId: other.businessId, day: from, metric: "revenue", dims: ["currency:GHS"], sum: 999_999 });
  });

  expect(await analyst.as.query(api.home.queries.grossVolume, range)).toEqual({
    currency: "GHS",
    points: [{ day: from, valueMinor: 12_345 }, { day: middle, valueMinor: 0 }, { day: to, valueMinor: 0 }],
    currentMinor: 12_345, previousMinor: 5_000, hasData: true, hasPreviousData: true,
  });
  expect(await analyst.as.query(api.home.queries.grossVolume, { businessId, from: to, to })).toMatchObject({
    currentMinor: 0, previousMinor: 0, hasData: true, hasPreviousData: false,
  });
  expect(await analyst.as.query(api.home.queries.grossVolume, args)).toMatchObject({
    currentMinor: 0, previousMinor: 0, hasData: false, hasPreviousData: true,
  });
  await expectAppError(agent.as.query(api.home.queries.grossVolume, range), "FORBIDDEN");
  await expectAppError(analyst.as.query(api.home.queries.grossVolume, { ...range, businessId: other.businessId }), "NOT_FOUND");
  await expectAppError(analyst.as.query(api.home.queries.grossVolume, { ...range, from: addDays(to, -90) }), "VALIDATION");
}, 15_000);

test("attention rules are tenant-scoped, deeply linked and permission filtered", async () => {
  const { t, owner, analyst, businessId, branchId, args } = await setup();
  const now = Date.now();
  const contactId = await owner.as.mutation(api.contacts.mutations.create, {
    businessId, phone: "+12025550192", fields: { firstName: "Hot prospect", branchId, leadTemperature: "hot" },
  });
  const conversationId = await owner.as.mutation(api.inbox.mutations.startConversation, { businessId, contactId, channel: "sms" });
  const another = await createWorkspace(t, owner);
  await t.run(async ctx => {
    await ctx.db.patch(conversationId, { needsReply: true, slaDueAt: now - MINUTE, lastInboundAt: now - 50 * MINUTE });
    await ctx.db.insert("tasks", {
      businessId, type: "follow_up", status: "open", title: "Call", contactId, conversationId,
      assigneeUserId: owner.id, createdBy: owner.id, createdAt: now - 10 * MINUTE, dueAt: now - MINUTE,
    });
    const [campaign] = await seedCampaigns(ctx, businessId);
    await ctx.db.patch(campaign, { status: "pending_approval" });
    await recordEvent(ctx, { businessId, contactId, conversationId, channel: "sms", source: "qr", type: "enquiry.created",
      at: now, summary: "New enquiry from a hot lead.", showInFeed: true });
  });
  const rows = await owner.as.query(api.home.queries.attention, { businessId, branchId, channel: "sms", now });
  expect(rows.slice(0, 2).map(row => row.kind)).toEqual(["hot", "sla"]);
  expect(rows).toEqual(expect.arrayContaining([
    expect.objectContaining({ kind: "unassigned", count: 1, href: expect.stringContaining("unassigned_open") }),
    expect.objectContaining({ kind: "followups", count: 1 }),
    expect.objectContaining({ kind: "approval", count: 1 }),
  ]));
  const hot = await owner.as.query(api.inbox.queries.list, { businessId, branchId, filter: "hot_waiting",
    paginationOpts: { numItems: 10, cursor: null }, now });
  expect(hot.page.map(row => row.conversation._id)).toEqual([conversationId]);
  expect(await analyst.as.query(api.home.queries.attention, { businessId, now })).toEqual([]);
  await expectAppError(owner.as.query(api.home.queries.attention, { businessId, branchId: another.branchId }), "NOT_FOUND");
  const activity = await analyst.as.query(api.home.queries.activity, {
    ...args, branchId, channel: "sms", paginationOpts: { numItems: 1, cursor: null },
  });
  expect(activity.page).toMatchObject([{
    summary: "New enquiry from a hot lead.", href: `/dashboard/contacts/${contactId}`,
    type: "enquiry.created", channel: "sms", isQr: true,
  }]);
  expect((await analyst.as.query(api.home.queries.summary, args))).toHaveLength(7);
}, 15_000);

test("charts and insights use matching groups and the minimum send count", async () => {
  const { t, analyst, businessId, args } = await setup();
  await t.run(async ctx => {
    const now = Date.now();
    const startSegment = (name: string) => ctx.db.insert("segments", {
      businessId, name, type: "static", rules: { match: "all", include: [], exclude: [] },
      contactCount: 0, countStatus: "fresh", createdBy: "system", createdAt: now, updatedAt: now,
    });
    const [campaign] = await seedCampaigns(ctx, businessId);
    const [returning, newLeads, tiny] = await Promise.all([startSegment("Returning customers"), startSegment("New leads"), startSegment("Small audience")]);
    for (const [segment, sent, replied, channel] of [
      [returning, 42, 21, "sms"], [newLeads, 40, 9, "whatsapp"], [tiny, 29, 29, "sms"],
    ] as const) {
      const dims = [`segment:${segment}`, `channel:${channel}`, `campaign:${campaign}`, "campaign:all"];
      await bumpStat(ctx, { businessId, metric: "messages_sent", day: args.from, count: sent, dims });
      await bumpStat(ctx, { businessId, metric: "replies", day: args.from, count: replied, dims });
    }
    await bumpStat(ctx, { businessId, metric: "messages_delivered", day: args.from, dims: [`campaign:${campaign}`], count: 87 });
    await bumpStat(ctx, { businessId, metric: "leads_new", day: args.from, dims: ["source:qr"], count: 25 });
  });
  const charts = await analyst.as.query(api.home.queries.charts, args);
  expect(charts.topSegments.map(segment => segment.label)).toEqual(["Returning customers", "New leads"]);
  expect(charts.funnel.find(row => row.stage === "messages_sent")?.count).toBe(111);
  expect(charts.funnel.find(row => row.stage === "messages_delivered")?.count).toBe(87);
  expect(charts.sources).toEqual([{ source: "qr", count: 25 }]);
  expect(charts.replies).toEqual([{ day: args.from, count: 59 }]);
  const insights = await analyst.as.query(api.home.queries.insights, args);
  expect(insights.some(row => row.kind === "segment" && row.text.includes("Returning customers"))).toBe(true);
  expect(insights.length).toBeLessThanOrEqual(3);
});
