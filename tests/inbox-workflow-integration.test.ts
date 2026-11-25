import { expect, test } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { MINUTE } from "../convex/lib/time";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex } from "./helpers/workspace";

const page = { paginationOpts: { numItems: 40, cursor: null } };

async function setup() {
  const t = setupConvex();
  const owner = await createUser(t, "workflow-owner@example.invalid");
  const agent = await createUser(t, "workflow-agent@example.invalid");
  const analyst = await createUser(t, "workflow-analyst@example.invalid");
  const { businessId, branchId } = await createWorkspace(t, owner);
  const agentMembership = await addMember(t, businessId, agent, "agent");
  await addMember(t, businessId, analyst, "analyst");
  const contact = await owner.as.mutation(api.contacts.mutations.create, {
    businessId, phone: "+233241234567", fields: { firstName: "Ama" },
    consent: { status: "granted", source: "manual" },
  });
  const conversationId = await owner.as.mutation(api.inbox.mutations.startConversation, {
    businessId, contactId: contact, channel: "sms",
  });
  return { t, owner, agent, analyst, businessId, branchId, agentMembership, contact, conversationId };
}

test("closing notes, spam, temperature and opt-out stay in the conversation workflow", async () => {
  const { t, owner, agent, analyst, businessId, conversationId, contact } = await setup();
  const args = { businessId, conversationId };
  await expectAppError(analyst.as.mutation(api.inbox.mutations.close, args), "FORBIDDEN");
  await agent.as.mutation(api.inbox.mutations.setLeadTemperature, { ...args, temperature: "hot" });
  expect((await owner.as.query(api.inbox.queries.list, { businessId, lead: "hot", ...page })).page)
    .toHaveLength(1);
  await agent.as.mutation(api.inbox.mutations.close, { ...args, note: "Asked us to follow up next week." });
  await agent.as.mutation(api.inbox.mutations.close, { ...args, note: "Retry should not add a note." });
  await agent.as.mutation(api.inbox.mutations.setStatus, { ...args, status: "open" });
  await agent.as.mutation(api.inbox.mutations.markSpam, args);
  expect((await owner.as.query(api.inbox.queries.list, { businessId, ...page })).page).toHaveLength(0);
  expect((await owner.as.query(api.inbox.queries.list, { businessId, filter: "spam", ...page })).page).toHaveLength(1);
  await expectAppError(agent.as.mutation(api.inbox.mutations.sendMessage, { ...args, body: "Blocked" }), "CONFLICT");
  await agent.as.mutation(api.inbox.mutations.setStatus, { ...args, status: "open" });
  await agent.as.mutation(api.inbox.mutations.optOut, { ...args, channel: "sms" });
  await agent.as.mutation(api.inbox.mutations.optOut, { ...args, channel: "sms" });
  expect((await t.run(ctx => ctx.db.get(contact)))?.optOut.sms).toBeTypeOf("number");
  await expectAppError(agent.as.mutation(api.inbox.mutations.sendMessage, { ...args, body: "Blocked" }), "SEND_BLOCKED");

  const messages = (await owner.as.query(api.inbox.queries.messages, { ...args, ...page })).page;
  expect(messages.filter(message => message.kind === "note").map(message => message.body))
    .toEqual(["Asked us to follow up next week."]);
  expect(messages.filter(message => message.kind === "system").map(message => message.body))
    .toEqual(expect.arrayContaining([
      "Conversation closed.", "Conversation reopened.", "Conversation marked as spam.",
      "Lead temperature set to hot.", "Contact opted out of SMS.",
    ]));
  expect(messages.filter(message => message.body === "Contact opted out of SMS.")).toHaveLength(1);
  expect(messages.filter(message => message.direction === "outbound")).toHaveLength(0);
}, 15_000);

test("sending and scheduling is atomic and deduplicates both the message and task", async () => {
  const { t, agent, businessId, conversationId } = await setup();
  const args = { businessId, conversationId, channel: "sms" as const, body: "I'll check.", requestId: "followup-test-send" };
  await expectAppError(agent.as.mutation(api.inbox.mutations.sendMessage, {
    ...args, followUp: { title: "Invalid date", dueAt: Date.now() - MINUTE },
  }), "VALIDATION");
  expect(await t.run(ctx => ctx.db.query("messages").collect())).toHaveLength(0);
  expect(await t.run(ctx => ctx.db.query("tasks").collect())).toHaveLength(0);
  const dueAt = Date.now() + 30 * MINUTE;
  const send = () => agent.as.mutation(api.inbox.mutations.sendMessage, {
    ...args, followUp: { title: "Check with the customer", dueAt },
  });
  const [first, second] = await Promise.all([send(), send()]);
  expect(second).toEqual(first);
  const tasks = await t.run(ctx => ctx.db.query("tasks").collect());
  expect(tasks).toMatchObject([{ assigneeUserId: agent.id, dueAt, conversationId, type: "follow_up" }]);
});

test("saved replies are workspace scoped and shortcuts are normalized and unique", async () => {
  const { t, agent, analyst, businessId } = await setup();
  const other = await createUser(t, "workflow-other@example.invalid");
  const outside = await createWorkspace(t, other);
  const args = { businessId };
  await expectAppError(analyst.as.query(api.inbox.savedReplies.list, args), "FORBIDDEN");
  const replyId = await agent.as.mutation(api.inbox.savedReplies.create, {
    ...args, title: " Opening hours ", body: " We’re open 9–5. ", shortcut: "/HOURS",
  });
  await expectAppError(agent.as.mutation(api.inbox.savedReplies.create, {
    ...args, title: "Another", body: "Another reply", shortcut: "hours",
  }), "CONFLICT");
  await expectAppError(other.as.mutation(api.inbox.savedReplies.remove, {
    businessId: outside.businessId, replyId,
  }), "NOT_FOUND");
  expect(await agent.as.query(api.inbox.savedReplies.list, args)).toMatchObject([
    { title: "Opening hours", body: "We’re open 9–5.", shortcut: "hours" },
  ]);
  await agent.as.mutation(api.inbox.savedReplies.update, { ...args, replyId, title: "Opening hours", body: "We’re open 10–5." });
  const [updated] = await agent.as.query(api.inbox.savedReplies.list, args);
  expect(updated.body).toBe("We’re open 10–5.");
  expect(updated.shortcut).toBeUndefined();
  await agent.as.mutation(api.inbox.savedReplies.remove, { ...args, replyId });
  expect(await agent.as.query(api.inbox.savedReplies.list, args)).toEqual([]);
});

test("assignment settings rotate eligible members and use the branch team", async () => {
  const { t, owner, agent, analyst, businessId, conversationId, contact, branchId, agentMembership } = await setup();
  const policy = { businessId, mode: "round_robin" as const, memberUserIds: [agent.id, owner.id] };
  await expectAppError(agent.as.mutation(api.inbox.workflow.setAssignmentPolicy, policy), "FORBIDDEN");
  await expectAppError(owner.as.mutation(api.inbox.workflow.setAssignmentPolicy, {
    ...policy, memberUserIds: [analyst.id],
  }), "VALIDATION");
  await owner.as.mutation(api.inbox.workflow.setAssignmentPolicy, policy);
  await owner.as.mutation(api.inbox.mutations.simulateInbound, { businessId, conversationId, body: "Hello" });
  expect(await t.run(ctx => ctx.db.get(conversationId))).toMatchObject({ assigneeUserId: agent.id });
  const next = await owner.as.mutation(api.channels.mutations.simulateInbound, {
    businessId, channelType: "sms", phone: "+233241234568", body: "Another enquiry",
  });
  expect(await t.run(ctx => ctx.db.get(next.conversationId))).toMatchObject({ assigneeUserId: owner.id });
  await owner.as.mutation(api.inbox.workflow.setAssignmentPolicy, { ...policy, mode: "branch" });
  const branch = await t.run(async ctx => {
    const id = await ctx.db.insert("branches", { businessId, name: "North", isDefault: false, createdAt: Date.now() });
    await ctx.db.patch(contact, { branchId: id });
    await ctx.db.patch(agentMembership, { branchIds: [id] });
    return id;
  });
  expect(branch).not.toBe(branchId);
  await owner.as.mutation(api.inbox.mutations.assign, { businessId, conversationId, assigneeUserId: null });
  await owner.as.mutation(api.inbox.mutations.simulateInbound, { businessId, conversationId, body: "Branch enquiry" });
  expect(await t.run(ctx => ctx.db.get(conversationId))).toMatchObject({ assigneeUserId: agent.id });
});

test("overdue replies and follow-ups notify once and a new breach can notify again", async () => {
  const { t, owner, agent, analyst, businessId, conversationId } = await setup();
  const args = { businessId, conversationId };
  const past = Date.now() - MINUTE;
  await t.run(ctx => ctx.db.patch(conversationId, { needsReply: true, slaDueAt: past }));
  const taskId: Id<"tasks"> = await owner.as.mutation(api.tasks.mutations.create, {
    ...args, title: "Call about the order", type: "follow_up", dueAt: past, assigneeUserId: agent.id,
  });

  await Promise.all([t.mutation(internal.inbox.internal.slaSweep, {}), t.mutation(internal.inbox.internal.slaSweep, {})]);
  await Promise.all([t.mutation(internal.tasks.internal.dueSweep, {}), t.mutation(internal.tasks.internal.dueSweep, {})]);
  const notifications = () => t.run(ctx => ctx.db.query("notifications").collect());
  const first = await notifications();
  expect(first.filter(row => row.type === "sla_breached").map(row => row.userId).sort()).toEqual([owner.id, agent.id].sort());
  expect(first.filter(row => row.type === "follow_up_due").map(row => row.userId)).toEqual([agent.id]);
  expect(first.some(row => row.userId === analyst.id)).toBe(false);
  expect((await t.run(ctx => ctx.db.get(taskId)))?.dueNotifiedAt).toBeTypeOf("number");

  await owner.as.mutation(api.inbox.mutations.assign, { ...args, assigneeUserId: agent.id });
  await owner.as.mutation(api.inbox.mutations.simulateInbound, { ...args, body: "I'm still waiting." });
  await t.run(ctx => ctx.db.patch(conversationId, { slaDueAt: past }));
  await t.mutation(internal.inbox.internal.slaSweep, {});
  const after = (await notifications()).filter(row => row.type === "sla_breached");
  expect(after).toHaveLength(3);
  expect(after.filter(row => row.userId === agent.id)).toHaveLength(2);
});