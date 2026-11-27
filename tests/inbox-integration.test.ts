import { afterEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { appendMessage } from "../convex/core/conversations";
import { DAY, MINUTE } from "../convex/lib/time";
import {
  addMember,
  createUser,
  createWorkspace,
  expectAppError,
  setupConvex,
} from "./helpers/workspace";

const page = { paginationOpts: { numItems: 30, cursor: null } };
const NOW = Date.parse("2026-11-25T11:00:00Z");

async function setup() {
  const t = setupConvex();
  const owner = await createUser(t, "inbox-owner@example.invalid");
  const agent = await createUser(t, "inbox-agent@example.invalid");
  const analyst = await createUser(t, "inbox-analyst@example.invalid");
  const outsider = await createUser(t, "inbox-outsider@example.invalid");
  const { businessId, branchId } = await createWorkspace(t, owner);
  const { businessId: otherBusiness } = await createWorkspace(t, outsider);
  await addMember(t, businessId, agent, "agent");
  await addMember(t, businessId, analyst, "analyst");
  const contactId = await owner.as.mutation(api.contacts.mutations.create, {
    businessId,
    phone: "+233241234567",
    fields: { firstName: "Ama", lifecycleStage: "new_lead", branchId },
    consent: { status: "granted", source: "in_person" },
  });
  return {
    t,
    owner,
    agent,
    analyst,
    outsider,
    contactId,
    businessId,
    otherBusiness,
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("Inbox queries and writes are scoped to Inbox managers and the workspace", async () => {
  const {
    owner,
    agent,
    analyst,
    outsider,
    contactId,
    businessId,
    otherBusiness,
  } = await setup();
  const [conversationId, sameId] = await Promise.all([
    owner.as.mutation(api.inbox.mutations.startConversation, {
      businessId,
      contactId,
    }),
    agent.as.mutation(api.inbox.mutations.startConversation, {
      businessId,
      contactId,
    }),
  ]);
  expect(conversationId).toBe(sameId);
  const args = { businessId, conversationId };
  await expectAppError(
    analyst.as.query(api.inbox.queries.list, { businessId, ...page }),
    "FORBIDDEN",
  );
  await expectAppError(
    analyst.as.query(api.inbox.queries.counts, { businessId }),
    "FORBIDDEN",
  );
  await expectAppError(
    outsider.as.query(api.inbox.queries.messages, { ...args, ...page }),
    "NOT_FOUND",
  );
  await expectAppError(
    outsider.as.mutation(api.inbox.mutations.markRead, {
      ...args,
      businessId: otherBusiness,
    }),
    "NOT_FOUND",
  );
  await expectAppError(
    analyst.as.mutation(api.inbox.mutations.addNote, {
      ...args,
      body: "Private",
    }),
    "FORBIDDEN",
  );
  await expectAppError(
    owner.as.mutation(api.inbox.mutations.assign, {
      ...args,
      assigneeUserId: outsider.id,
    }),
    "NOT_FOUND",
  );
  const rows = await agent.as.query(api.inbox.queries.list, {
    businessId,
    filter: "unassigned",
    search: "024 123 4567",
    lead: "new_lead",
    ...page,
  });
  expect(rows.page.map((row) => row.contact.name)).toEqual(["Ama"]);
  expect(
    await agent.as.query(api.inbox.queries.contactPanel, args),
  ).toMatchObject({ contact: { _id: contactId } });
}, 20_000);

test("closed-window WhatsApp blocks free text; demo inbound, notes, dedupe and delivery work end to end", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  const { t, owner, agent, contactId, businessId } = await setup();
  const conversationId = await owner.as.mutation(
    api.inbox.mutations.startConversation,
    { businessId, contactId, channel: "whatsapp" },
  );
  const args = { businessId, conversationId };
  expect(
    await expectAppError(
      agent.as.mutation(api.inbox.mutations.sendMessage, {
        ...args,
        body: "Hello",
      }),
      "SEND_BLOCKED",
    ),
  ).toMatchObject({ reason: "window_closed" });
  const note = await agent.as.mutation(api.inbox.mutations.addNote, {
    ...args,
    body: "Internal case notes",
  });
  expect(await t.run((ctx) => ctx.db.get(note))).toMatchObject({
    direction: "internal",
    status: "note",
    kind: "note",
  });
  await t.finishInProgressScheduledFunctions();
  const waiting = await agent.as.query(api.inbox.queries.messages, {
    ...args,
    ...page,
  });
  expect(waiting.page.map((item) => item.direction)).toEqual(["internal"]);
  expect(waiting.page[0].authorName).toBe(agent.name);
  const first = await owner.as.mutation(api.inbox.mutations.simulateInbound, {
    ...args,
    body: "Is the order ready?",
  });
  await agent.as.mutation(api.inbox.mutations.assign, {
    ...args,
    assigneeUserId: agent.id,
  });
  const latest = await owner.as.mutation(api.inbox.mutations.simulateInbound, {
    ...args,
    body: "Please let me know",
  });
  await agent.as.mutation(api.inbox.mutations.markRead, {
    ...args,
    lastSeenMessageId: first,
  });
  expect(
    await agent.as.query(api.inbox.queries.counts, { businessId }),
  ).toMatchObject({ mineUnread: 1, unassigned: 0 });
  expect(await t.run((ctx) => ctx.db.get(conversationId))).toMatchObject({
    unreadCount: 2,
    needsReply: true,
  });
  await agent.as.mutation(api.inbox.mutations.markRead, {
    ...args,
    lastSeenMessageId: latest,
  });
  expect(
    await agent.as.query(api.inbox.queries.counts, { businessId }),
  ).toMatchObject({ mineUnread: 0 });
  vi.setSystemTime(NOW + 2 * MINUTE);
  const activeRunId = await t.run(async (ctx) => {
    const automationId = await ctx.db.insert("automations", {
      businessId,
      name: "Follow-up",
      category: "post_service",
      status: "active",
      triggerType: "manual",
      triggerConfig: {},
      graph: { nodes: [], edges: [] },
      version: 1,
      settings: { reentry: "never", respectQuietHours: true },
      createdBy: owner.id,
      createdAt: NOW,
      updatedAt: NOW,
    });
    const runId = await ctx.db.insert("automationRuns", {
      businessId,
      automationId,
      automationVersion: 1,
      contactId,
      conversationId,
      status: "waiting_time",
      currentNodeId: "wait",
      wakeToken: 0,
      context: {},
      isTest: false,
      steps: 1,
      startedAt: NOW,
      updatedAt: NOW,
      waitUntil: NOW + DAY,
    });
    await ctx.db.patch(conversationId, { activeAutomationRunId: runId });
    return runId;
  });
  const send = {
    ...args,
    body: "Yes, it is ready",
    channel: "whatsapp" as const,
    requestId: "client_request_123",
  };
  const [message, replay] = await Promise.all([
    agent.as.mutation(api.inbox.mutations.sendMessage, send),
    agent.as.mutation(api.inbox.mutations.sendMessage, send),
  ]);
  expect(message).toEqual(replay);
  expect(await t.run((ctx) => ctx.db.get(activeRunId))).toMatchObject({
    status: "stopped",
    endReason: "agent_replied",
  });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(await t.run((ctx) => ctx.db.get(message.messageId))).toMatchObject({
    status: "read",
    body: "Yes, it is ready",
    purpose: "service",
  });
  expect(await t.run((ctx) => ctx.db.get(conversationId))).toMatchObject({
    firstResponseAt: NOW + 2 * MINUTE,
    status: "waiting_on_customer",
    needsReply: false,
  });
  const response = await t.run((ctx) =>
    ctx.db
      .query("events")
      .withIndex("by_business_type_time", (q) =>
        q
          .eq("businessId", businessId)
          .eq("type", "conversation.first_response"),
      )
      .collect(),
  );
  expect(response).toHaveLength(1);
  const thread = await t.run((ctx) => ctx.db.get(conversationId));
  expect(response[0].value).toBe(
    thread!.firstResponseAt! - thread!.firstInboundAt!,
  );
  await owner.as.mutation(api.contacts.mutations.optOut, {
    businessId,
    contactId,
    channel: "whatsapp",
  });
  expect(
    await expectAppError(
      agent.as.mutation(api.inbox.mutations.sendMessage, {
        ...args,
        body: "Another reply",
      }),
      "SEND_BLOCKED",
    ),
  ).toMatchObject({ reason: "opted_out" });
}, 20_000);

test("assignment, status changes, and linked follow-ups keep their audit and queue state", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  const { t, owner, agent, contactId, businessId } = await setup();
  await t.run(async (ctx) => {
    const settings = await ctx.db
      .query("businessSettings")
      .withIndex("by_business", (q) => q.eq("businessId", businessId))
      .unique();
    await ctx.db.patch(settings!._id, {
      messaging: {
        ...settings!.messaging,
        autoAssign: {
          mode: "round_robin",
          memberUserIds: [agent.id, owner.id],
          cursor: 0,
        },
      },
    });
  });
  const conversationId = await owner.as.mutation(
    api.inbox.mutations.startConversation,
    { businessId, contactId, channel: "sms" },
  );
  const args = { businessId, conversationId };
  await owner.as.mutation(api.inbox.mutations.simulateInbound, {
    ...args,
    body: "Please call me",
  });
  expect(await t.run((ctx) => ctx.db.get(conversationId))).toMatchObject({
    assigneeUserId: agent.id,
    lastMessagePreview: "Please call me",
  });
  const later = await owner.as.mutation(api.inbox.mutations.scheduleFollowUp, {
    ...args,
    title: "Later",
    dueAt: NOW + 3 * MINUTE,
    note: "Check order",
  });
  const sooner = await owner.as.mutation(api.inbox.mutations.scheduleFollowUp, {
    ...args,
    title: "Sooner",
    dueAt: NOW + MINUTE,
  });
  vi.setSystemTime(NOW + 2 * MINUTE);
  expect(
    (
      await agent.as.query(api.inbox.queries.list, {
        businessId,
        filter: "follow_up_due",
        ...page,
      })
    ).page,
  ).toHaveLength(1);
  await agent.as.mutation(api.tasks.mutations.complete, {
    businessId,
    taskId: sooner,
  });
  expect(await t.run((ctx) => ctx.db.get(conversationId))).toMatchObject({
    followUpAt: NOW + 3 * MINUTE,
  });
  await agent.as.mutation(api.tasks.mutations.complete, {
    businessId,
    taskId: later,
  });
  expect(
    (await t.run((ctx) => ctx.db.get(conversationId)))?.followUpAt,
  ).toBeUndefined();
  await agent.as.mutation(api.inbox.mutations.setStatus, {
    ...args,
    status: "closed",
  });
  expect(
    (
      await owner.as.query(api.inbox.queries.list, {
        businessId,
        filter: "closed",
        ...page,
      })
    ).page,
  ).toHaveLength(1);
  const messages = await owner.as.query(api.inbox.queries.messages, {
    ...args,
    ...page,
  });
  expect(
    messages.page.some(
      (row) => row.kind === "system" && row.body === "Conversation closed.",
    ),
  ).toBe(true);
  const audit = await t.run((ctx) => ctx.db.query("auditLog").collect());
  expect(audit.map((row) => row.action)).toEqual(
    expect.arrayContaining(["conversation.assigned", "conversation.closed"]),
  );
}, 20_000);

test("attachments can only be consumed by their uploader in the bound conversation", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  const { t, owner, agent, contactId, businessId } = await setup();
  const conversationId = await owner.as.mutation(
    api.inbox.mutations.startConversation,
    { businessId, contactId },
  );
  const args = { businessId, conversationId };
  await owner.as.mutation(api.inbox.mutations.simulateInbound, {
    ...args,
    channel: "whatsapp",
    body: "Can I see the file?",
  });
  const bytes = new TextEncoder().encode("%PDF-1.4\n").buffer;
  const attachmentId = await owner.as.action(api.inbox.media.upload, {
    ...args,
    bytes,
    fileName: "receipt.pdf",
  });
  await expectAppError(
    agent.as.mutation(api.inbox.mutations.sendMessage, {
      ...args,
      attachmentId,
    }),
    "NOT_FOUND",
  );
  const send = await owner.as.mutation(api.inbox.mutations.sendMessage, {
    ...args,
    attachmentId,
  });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  const message = (
    await owner.as.query(api.inbox.queries.messages, { ...args, ...page })
  ).page.find((row) => row._id === send.messageId);
  expect(message).toMatchObject({
    kind: "media",
    media: { mimeType: "application/pdf", fileName: "receipt.pdf" },
    mediaUrl: expect.any(String),
  });
  vi.setSystemTime(NOW + DAY);
  expect(
    await t.run((ctx) => ctx.db.system.get(message!.media!.storageId)),
  ).toBeTruthy();
}, 20_000);

test("conversions attribute a recent delivered campaign to a dormant contact and update the recipient", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  const { t, owner, contactId, businessId } = await setup();
  const conversationId = await owner.as.mutation(
    api.inbox.mutations.startConversation,
    { businessId, contactId, channel: "sms" },
  );
  const campaignId = await owner.as.mutation(
    api.campaigns.mutations.createDraftForContacts,
    { businessId, contactIds: [contactId] },
  );
  await t.run(async (ctx) => {
    await ctx.db.patch(contactId, {
      createdAt: NOW - 80 * DAY,
      lastInteractionAt: NOW - 75 * DAY,
    });
    await appendMessage(ctx, {
      businessId,
      contactId,
      conversationId,
      channelType: "sms",
      direction: "outbound",
      kind: "text",
      body: "Interested in an appointment?",
      status: "delivered",
      campaignId,
      sourceType: "campaign",
      createdAt: NOW - DAY,
    });
  });
  const conversionId = await owner.as.mutation(
    api.inbox.mutations.markConverted,
    {
      businessId,
      conversationId,
      type: "booking",
      valueMinor: 2000,
      note: "Booked in store",
    },
  );
  expect(await t.run((ctx) => ctx.db.get(conversionId))).toMatchObject({
    contactId,
    campaignId,
    reactivation: true,
    valueMinor: 2000,
    currency: "GHS",
  });
  const recipient = await t.run((ctx) =>
    ctx.db
      .query("campaignRecipients")
      .withIndex("by_campaign_contact", (q) =>
        q.eq("campaignId", campaignId).eq("contactId", contactId),
      )
      .unique(),
  );
  const conversion = await t.run((ctx) => ctx.db.get(conversionId));
  expect(recipient?.convertedAt).toBe(conversion?.at);
  expect(await t.run((ctx) => ctx.db.get(conversationId))).toMatchObject({
    status: "converted",
    convertedAt: conversion?.at,
  });
}, 20_000);
