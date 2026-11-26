import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { linearGraph } from "../convex/automations/graph";
import { DAY } from "../convex/lib/time";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex, type TestConvex } from "./helpers/workspace";

const day = "2026-11-25";
const noon = Date.parse(day + "T12:00:00Z");
const paginationOpts = { cursor: null, numItems: 20 };

beforeEach(() => {
  vi.useFakeTimers({ now: noon });
  vi.spyOn(Math, "random").mockReturnValue(0.99); // deterministic delivery on demo, with no automatic replies
  vi.stubEnv("CULIO_DEV_PLAN", "");
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function advance(t: TestConvex, ms: number) {
  vi.advanceTimersByTime(ms);
  for (let step = 0; step < 8; step++) {
    vi.advanceTimersByTime(1);
    await t.finishInProgressScheduledFunctions();
  }
}

test("G2: a Winback campaign connects its audience, Inbox replies, suppression and Home conversion totals", async () => {
  const t = setupConvex();
  const owner = await createUser(t, "winback-owner@example.invalid");
  const agent = await createUser(t, "winback-agent@example.invalid");
  const { businessId, branchId } = await createWorkspace(t, owner);
  await t.run(ctx => ctx.db.insert("billing", {
    userId: owner.id, plan: "culio", status: "active", currentPeriodEnd: noon + DAY,
    cancelAtPeriodEnd: false, eventCreatedAt: noon, updatedAt: noon,
  }));
  const inviteId = await owner.as.mutation(api.workspace.team.invite, { businessId, email: agent.email, role: "agent", branchIds: [branchId] });
  const scheduledInvite = await t.run(async ctx => (await ctx.db.system.query("_scheduled_functions").collect())
    .find(row => row.name.endsWith("workspace/team:sendInvite") && row.args[0].inviteId === inviteId));
  const token = scheduledInvite?.args[0].token;
  expect(typeof token).toBe("string");
  expect(await agent.as.mutation(api.workspace.team.acceptInvite, { token })).toBe(businessId);
  const dormantVisit = noon - 65 * DAY;
  const contactIds = await Promise.all(
    [
      { phone: "0245550101", firstName: "Ama", lastVisitAt: dormantVisit },
      { phone: "0245550102", firstName: "Kofi", lastVisitAt: dormantVisit },
      { phone: "0245550103", firstName: "Esi", lastVisitAt: noon - DAY },
    ].map(({ phone, ...fields }) => owner.as.mutation(api.contacts.mutations.create, {
      businessId, phone, fields: { ...fields, whatsapp: "yes" },
      consent: { status: "granted", source: "manual" },
    })),
  );
  const [ama, kofi] = contactIds;
  const rules = {
    match: "all" as const,
    include: [{ field: "lastVisitAt", op: "more_than_days_ago", value: 60 }],
    exclude: [],
  };
  const preview = await owner.as.query(api.segments.queries.preview, { businessId, rules });
  expect(preview).toMatchObject({ exact: true, matched: 2 });
  const segmentId = await owner.as.mutation(api.segments.mutations.create, {
    businessId, name: "Inactive 60 days", type: "dynamic", rules,
  });

  const templateId = await owner.as.mutation(api.templates.mutations.create, {
    businessId, channel: "whatsapp", name: "Return visit offer", category: "winback",
    body: "Hi {{first_name}}, come back to {{business_name}} for a return visit offer.",
  });
  await owner.as.mutation(api.templates.mutations.submit, { businessId, templateId });
  await t.finishAllScheduledFunctions(vi.runAllTimers);

  const campaignId = await owner.as.mutation(api.campaigns.mutations.create, {
    businessId, segmentId, templateId, goal: "winback", name: "Win back inactive customers",
  });
  const campaign = { businessId, campaignId };
  await owner.as.mutation(api.campaigns.mutations.update, {
    ...campaign, channelStrategy: "whatsapp_only", confirmations: { consent: true, smsOptOut: false },
  });
  await owner.as.mutation(api.campaigns.mutations.sendTest, { ...campaign, phone: "0205550100" });
  await owner.as.mutation(api.campaigns.mutations.launch, campaign);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(await owner.as.query(api.campaigns.queries.get, campaign)).toMatchObject({
    campaign: { status: "completed" }, template: { status: "approved" },
    stats: { sent: 2, delivered: 2, replies: 0, conversions: 0 },
  });
  const { page: recipients } = await owner.as.query(api.campaigns.queries.recipients, { ...campaign, paginationOpts });
  expect(recipients.map(row => row.contactId).sort()).toEqual([ama, kofi].sort());
  expect(recipients.every(row => row.status === "delivered")).toBe(true);

  const { conversationId } = await agent.as.mutation(api.channels.mutations.simulateInbound, {
    businessId, contactId: ama, channelType: "whatsapp", body: "Yes, please book my visit.",
  });
  const thread = { businessId, conversationId };
  expect(await agent.as.query(api.inbox.queries.contactPanel, thread)).toMatchObject({
    campaign: { id: campaignId, name: "Win back inactive customers" },
    conversation: { unreadCount: 1, assigneeUserId: null },
  });
  const messages = await agent.as.query(api.inbox.queries.messages, { ...thread, paginationOpts });
  expect(messages.page).toEqual(expect.arrayContaining([
    expect.objectContaining({ direction: "outbound", templateId, body: expect.stringContaining("Hi Ama,") }),
  ]));
  const attention = () => owner.as.query(api.home.queries.attention, { businessId, now: Date.now() });
  expect((await attention()).find(item => item.kind === "unassigned")?.count).toBe(2);
  const { page: replies } = await owner.as.query(api.campaigns.queries.replies, { ...campaign, paginationOpts });
  expect(replies).toMatchObject([{ contactId: ama, conversationId }]);

  await agent.as.mutation(api.inbox.mutations.assign, { ...thread, assigneeUserId: agent.id });
  expect((await attention()).find(item => item.kind === "unassigned")?.count).toBe(1);
  await agent.as.mutation(api.inbox.mutations.markConverted, { ...thread, type: "booking", valueMinor: 15_000 });
  await expectAppError(agent.as.query(api.workspace.settings.get, { businessId }), "FORBIDDEN");
  await expectAppError(agent.as.query(api.plans.queries.overview, { businessId }), "FORBIDDEN");
  await owner.as.mutation(api.channels.mutations.simulateInbound, {
    businessId, contactId: kofi, channelType: "whatsapp", body: "STOP",
  });
  const nextCampaignId = await owner.as.mutation(api.campaigns.mutations.duplicate, campaign);
  expect(await owner.as.query(api.campaigns.queries.estimate, { businessId, campaignId: nextCampaignId })).toMatchObject({
    audience: 2, whatsappReachable: 1, excluded: { optedOut: 1 },
  });
  expect(await owner.as.query(api.campaigns.queries.get, campaign)).toMatchObject({
    stats: { sent: 2, delivered: 2, replies: 1, conversions: 1, optOuts: 1 },
  });
  const { page: completed } = await owner.as.query(api.campaigns.queries.list, { businessId, status: "completed", paginationOpts });
  expect(completed).toMatchObject([{ _id: campaignId, stats: { delivered: recipients.length, replies: 1, conversions: 1 } }]);
  const { page: conversions } = await owner.as.query(api.campaigns.queries.conversions, { ...campaign, paginationOpts });
  expect(conversions).toMatchObject([{ contactId: ama, assigneeUserId: agent.id, valueMinor: 15_000 }]);
  const cards = await owner.as.query(api.home.queries.summary, { businessId, from: day, to: day });
  expect(cards).toEqual(expect.arrayContaining([
    expect.objectContaining({ metric: "campaigns_sent", current: 1 }),
    expect.objectContaining({ metric: "replies", current: 1 }),
    expect.objectContaining({ metric: "revenue", current: 15_000 }),
  ]));
  await owner.as.mutation(api.segments.mutations.archive, { businessId, segmentId });
  expect(await owner.as.query(api.segments.queries.listForPicker, { businessId })).toEqual([]);
  expect(await owner.as.query(api.campaigns.queries.get, campaign)).toMatchObject({ segment: { _id: segmentId } });
}, 20_000);

test("G3: QR and website captures reach the Inbox, with automation branching, follow-up and lead attribution", async () => {
  vi.stubEnv("SITE_URL", "https://culio.test");
  vi.stubEnv("CONVEX_SITE_URL", "https://local-gate.convex.site");
  vi.stubEnv("BILLING_DEV_CONTROLS", "true");
  vi.stubEnv("BACHS_ENVIRONMENT", "sandbox");
  vi.stubEnv("CONVEX_CLOUD_URL", "https://tremendous-corgi-22.convex.cloud");
  vi.stubEnv("CULIO_DEV_PLAN", "starter");
  const t = setupConvex();
  const owner = await createUser(t, "capture-owner@example.invalid");
  const frontDesk = await createUser(t, "front-desk@example.invalid");
  const { businessId, whatsappChannelId } = await createWorkspace(t, owner);
  await addMember(t, businessId, frontDesk, "agent");

  const tagId = await owner.as.mutation(api.contacts.tags.create, { businessId, name: "Front desk QR", color: "#3f6db5" });
  const link = await owner.as.mutation(api.capture.mutations.create, {
    businessId, channelId: whatsappChannelId, kind: "qr", name: "Front desk", openingMessage: "Can I make a booking?",
    tagIds: [tagId],
  });
  const followUp = "Checking in about your booking. Please reply with a date that works for you.";
  const templateId = await owner.as.mutation(api.templates.mutations.create, {
    businessId, name: "Booking follow-up", category: "appointment_reminder", channel: "whatsapp",
    body: followUp, waCategory: "utility",
  });
  await owner.as.mutation(api.templates.mutations.submit, { businessId, templateId });
  await t.finishAllScheduledFunctions(vi.runAllTimers);

  const automationId = await owner.as.mutation(api.automations.mutations.createFromTemplate, { businessId, systemKey: "lead_capture" });
  const automation = { businessId, automationId };
  const graph = linearGraph([
    { id: "qr", type: "trigger", config: { type: "capture_link" } },
    { id: "service", type: "ask_question", config: { channel: "whatsapp", body: "What service are you interested in?", saveAs: "service", timeoutMinutes: 60 }, next: { reply: "type", timeout: "end" } },
    { id: "type", type: "condition", config: { contextKey: "service", op: "contains", value: "waxing" }, next: { yes: "assign", no: "end" } },
    { id: "assign", type: "assign_conversation", config: { userId: frontDesk.id } },
    { id: "date", type: "ask_question", config: { channel: "whatsapp", body: "Which date works for you?", saveAs: "date", timeoutMinutes: 1440 }, next: { reply: "end", timeout: "follow-up" } },
    { id: "follow-up", type: "send_whatsapp", config: { templateId } },
    { id: "end", type: "stop" },
  ]);
  await owner.as.mutation(api.automations.mutations.updateGraph, { ...automation, graph });
  const alternative = await owner.as.query(api.automations.queries.simulate, { ...automation, answers: { service: "Braids" } });
  expect(alternative.path.map(step => step.nodeId)).toEqual(["qr", "service", "type", "end"]);
  await owner.as.mutation(api.automations.mutations.activate, automation);
  const second = await owner.as.mutation(api.automations.mutations.createFromTemplate, { businessId, systemKey: "birthday_offer" });
  expect(await expectAppError(owner.as.mutation(api.automations.mutations.activate, {
    businessId, automationId: second,
  }), "PLAN_LIMIT")).toMatchObject({ plan: "starter", limit: "activeAutomations", max: 1 });

  const scan = await t.mutation(api.capture.redirects.scan, { code: link.code });
  expect(scan).toMatchObject({ demo: true, prefilledText: expect.stringContaining(link.refToken) });
  const { conversationId } = await owner.as.mutation(api.channels.mutations.simulateInbound, {
    businessId, phone: "0245550110", channelType: "whatsapp", body: scan!.prefilledText,
  });
  const thread = { businessId, conversationId };
  await advance(t, 5_000);
  const captured = await owner.as.query(api.inbox.queries.contactPanel, thread);
  expect(captured).toMatchObject({
    contact: { source: "qr", sourceDetail: link.linkId, tagIds: [tagId] },
    activeRun: { status: "waiting_reply", currentNodeId: "service" },
  });
  await owner.as.mutation(api.channels.mutations.simulateInbound, {
    businessId, contactId: captured.contact._id, channelType: "whatsapp", body: "waxing",
  });
  await advance(t, 5_000);
  const routed = await frontDesk.as.query(api.inbox.queries.contactPanel, thread);
  expect(routed).toMatchObject({
    conversation: { assigneeUserId: frontDesk.id },
    activeRun: { status: "waiting_reply", currentNodeId: "date", context: { service: "waxing" } },
  });
  const beforeTimeout = await frontDesk.as.query(api.inbox.queries.messages, { ...thread, paginationOpts });
  expect(beforeTimeout.page.filter(row => row.direction === "outbound").map(row => row.body)).toEqual(
    expect.arrayContaining(["Which date works for you?", "What service are you interested in?"]),
  );
  expect(beforeTimeout.page.some(row => row.body === followUp)).toBe(false);

  await advance(t, DAY + 5_000);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  const afterTimeout = await frontDesk.as.query(api.inbox.queries.messages, { ...thread, paginationOpts });
  expect(afterTimeout.page).toEqual(expect.arrayContaining([
    expect.objectContaining({ direction: "outbound", body: followUp, status: "delivered", templateId }),
  ]));
  const { run, steps } = await owner.as.query(api.automations.queries.runDetail, { businessId, runId: routed.activeRun!._id });
  expect(run.status).toBe("completed");
  expect(steps.map(step => step.nodeId)).toContain("follow-up");

  vi.stubEnv("CULIO_DEV_PLAN", "pro");
  const key = await owner.as.mutation(api.integrations.mutations.connectWebsiteForm, { businessId });
  const submission = await t.fetch("/hooks/lead/" + key, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Esi", phone: "0245550111", message: "Do you have a Saturday appointment?", consent: true }),
  });
  expect(submission.status).toBe(200);
  const formInbox = await frontDesk.as.query(api.inbox.queries.list, { businessId, search: "Esi", paginationOpts });
  expect(formInbox.page).toHaveLength(1);
  const formLead = await frontDesk.as.query(api.inbox.queries.contactPanel, {
    businessId, conversationId: formInbox.page[0].conversation._id,
  });
  expect(formLead.contact).toMatchObject({ firstName: "Esi", source: "website" });

  const report = await owner.as.query(api.analytics.reports.report, {
    businessId, section: "lead-sources", fromDay: day, toDay: "2026-11-26",
  });
  expect(report.current.tables[0].rows.map(row => row.cells.slice(0, 2))).toEqual(expect.arrayContaining([
    ["QR code", 1], ["Website", 1],
  ]));
}, 20_000);
