import { expect, test } from "vitest";
import { api } from "../convex/_generated/api";
import { softDeleteContact } from "../convex/core/contacts";
import { DAY } from "../convex/lib/time";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex, type TestConvex, type TestUser, type Workspace } from "./helpers/workspace";

async function thread(t: TestConvex, owner: TestUser, workspace: Workspace, phone: string) {
  const { businessId } = workspace;
  const contactId = await owner.as.mutation(api.contacts.mutations.create, {
    businessId, phone, fields: { firstName: "Ama", email: "private@example.test" },
  });
  const conversationId = await owner.as.mutation(api.inbox.mutations.startConversation, { businessId, contactId });
  return { businessId, contactId, conversationId };
}

test("both smart helper endpoints require Inbox access and a matching workspace thread", async () => {
  const t = setupConvex();
  const owner = await createUser(t, "owner@inbox-ai.test");
  const analyst = await createUser(t, "analyst@inbox-ai.test");
  const stranger = await createUser(t, "stranger@inbox-ai.test");
  const workspace = await createWorkspace(t, owner);
  const other = await createWorkspace(t, owner);
  const { conversationId } = await thread(t, owner, workspace, "+233241234567");
  const args = { businessId: workspace.businessId, conversationId };
  await addMember(t, workspace.businessId, analyst, "analyst");
  await expectAppError(t.mutation(api.inbox.mutations.reserveAi, args), "UNAUTHENTICATED");
  await expectAppError(analyst.as.mutation(api.inbox.mutations.reserveAi, args), "FORBIDDEN");
  await expectAppError(analyst.as.query(api.inbox.queries.aiContext, args), "FORBIDDEN");
  await expectAppError(stranger.as.query(api.inbox.queries.aiContext, args), "NOT_FOUND");
  await expectAppError(owner.as.mutation(api.inbox.mutations.reserveAi, { ...args, businessId: other.businessId }), "NOT_FOUND");
  await expectAppError(owner.as.query(api.inbox.queries.aiContext, { ...args, businessId: other.businessId }), "NOT_FOUND");
  expect(await t.run(ctx => ctx.db.query("aiUsage").collect())).toEqual([]);
});

test("the rolling quota is per account across workspaces and concurrent reservations cannot exceed it", async () => {
  const t = setupConvex();
  const owner = await createUser(t, "owner@inbox-ai.test");
  const agent = await createUser(t, "agent@inbox-ai.test");
  const one = await createWorkspace(t, owner);
  const two = await createWorkspace(t, owner);
  await addMember(t, one.businessId, agent, "agent");
  const { businessId, conversationId } = await thread(t, owner, one, "+233241234567");
  const second = await thread(t, owner, two, "+233241234568");
  const args = { businessId, conversationId };
  const other = { businessId: second.businessId, conversationId: second.conversationId };
  for (let index = 0; index < 39; index++) {
    const reservation = await owner.as.mutation(api.inbox.mutations.reserveAi, index % 2 ? args : other);
    expect(reservation.remaining).toBe(39 - index);
  }
  const results = await Promise.allSettled([
    owner.as.mutation(api.inbox.mutations.reserveAi, args),
    owner.as.mutation(api.inbox.mutations.reserveAi, other),
  ]);
  expect(results.filter(result => result.status === "fulfilled")).toEqual([{ status: "fulfilled", value: { remaining: 0 } }]);
  const error = await expectAppError(owner.as.mutation(api.inbox.mutations.reserveAi, other), "RATE_LIMITED");
  expect(error.retryAfter).toBeGreaterThan(0);
  expect(await agent.as.mutation(api.inbox.mutations.reserveAi, args)).toEqual({ remaining: 39 });
  await t.run(async ctx => {
    const usage = await ctx.db.query("aiUsage").withIndex("by_account_feature", q =>
      q.eq("userId", owner.id).eq("feature", "inbox_smart_helper")).unique();
    await ctx.db.patch(usage!._id, { requests: [Date.now() - DAY - 1000] });
  });
  expect(await owner.as.mutation(api.inbox.mutations.reserveAi, other)).toEqual({ remaining: 39 });
});

test("context includes only recent customer-facing text and lead fields can be reviewed, edited, and cleared", async () => {
  const t = setupConvex();
  const owner = await createUser(t, "owner@inbox-ai.test");
  const workspace = await createWorkspace(t, owner);
  const { businessId, conversationId, contactId } = await thread(t, owner, workspace, "+233241234567");
  await expectAppError(owner.as.mutation(api.contacts.mutations.update, {
    businessId, contactId, fields: { leadDate: "2026-02-30" },
  }), "VALIDATION");
  await owner.as.mutation(api.contacts.mutations.update, {
    businessId, contactId, fields: { leadDate: "2026-12-07", leadBudget: "Up to GHS 250" },
  });
  await t.run(async ctx => {
    for (let index = 0; index < 33; index++) {
      await ctx.db.insert("messages", {
        businessId, conversationId, contactId, body: "Customer text " + index, direction: "inbound", kind: "text",
        status: "received", attempts: 0, sourceType: "customer", createdAt: index * 1000,
      });
    }
    await ctx.db.insert("messages", {
      businessId, conversationId, contactId, body: "Private note", direction: "internal", kind: "note",
      status: "note", attempts: 0, sourceType: "agent", createdAt: 33_000,
    });
    await ctx.db.insert("messages", {
      businessId, conversationId, contactId, body: "Unsent text", direction: "outbound", kind: "text",
      status: "failed", attempts: 1, sourceType: "agent", createdAt: 34_000,
    });
  });
  const context = await owner.as.query(api.inbox.queries.aiContext, { businessId, conversationId });
  expect(context.messages).toHaveLength(28);
  expect(context.messages.at(0)?.text).toBe("Customer text 5");
  expect(context.messages.at(-1)?.text).toBe("Customer text 32");
  expect(context.contact).toEqual({ firstName: "Ama", leadDate: "2026-12-07", leadBudget: "Up to GHS 250" });
  await owner.as.mutation(api.contacts.mutations.update, {
    businessId, contactId, fields: {}, clear: ["leadDate"],
  });
  expect((await t.run(ctx => ctx.db.get(contactId)))?.leadDate).toBeUndefined();
  await t.run(ctx => softDeleteContact(ctx, contactId, { type: "user", userId: owner.id }));
  expect((await t.run(ctx => ctx.db.get(contactId)))?.leadBudget).toBeUndefined();
});
