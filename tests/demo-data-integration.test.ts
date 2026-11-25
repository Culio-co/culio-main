import { expect, test } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { bumpStat, readStats } from "../convex/core/events";
import { dayKey } from "../convex/lib/time";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex } from "./helpers/workspace";

const page = { paginationOpts: { numItems: 50, cursor: null } };

test("demo seeding is idempotent and clearing preserves real records and adopted resources", async () => {
  const t = setupConvex();
  const owner = await createUser(t, "demo-owner@example.invalid");
  const { businessId } = await createWorkspace(t, owner);
  const args = { businessId };
  const realContact = await owner.as.mutation(api.contacts.mutations.create, {
    ...args, phone: "+12025550100", fields: { firstName: "Existing customer" },
  });
  const realConversation = await owner.as.mutation(api.inbox.mutations.startConversation, { ...args, contactId: realContact });
  const day = await t.run(async ctx => {
    const business = (await ctx.db.get(businessId))!;
    const date = dayKey(Date.now(), business.timezone);
    await bumpStat(ctx, { ...args, metric: "messages_sent", dims: [], count: 7, day: date });
    return date;
  });

  const results = await Promise.all([
    owner.as.mutation(api.workspace.demo.load, args),
    owner.as.mutation(api.workspace.demo.load, args),
  ]);
  expect(results.map(result => result.changed).sort()).toEqual([false, true]);
  expect(await owner.as.query(api.workspace.demo.overview, args)).toMatchObject({
    contacts: 40, conversations: 8, campaigns: 2,
    activity: expect.arrayContaining([expect.objectContaining({ summary: expect.stringContaining("Rainy Day Promo") })]),
  });
  expect(await owner.as.query(api.home.queries.setup, args)).toMatchObject({ contacts: true, launch: false });
  const inbox = await owner.as.query(api.inbox.queries.list, { ...args, ...page });
  expect(inbox.page.filter(row => row.contact.isSample)).toHaveLength(8);
  expect(new Set(inbox.page.map(row => row.conversation.status))).toEqual(new Set(["open", "waiting_on_customer", "converted", "closed"]));

  const artifacts = await t.run(async ctx => {
    const seed = (await ctx.db.query("demoSeeds").withIndex("by_business", q => q.eq("businessId", businessId)).unique())!;
    const contacts = await Promise.all(seed.contactIds.map(id => ctx.db.get(id)));
    expect(contacts.every(contact => contact?.isSample && contact.phone !== "+12025550100")).toBe(true);
    expect(contacts.filter(contact => contact?.birthday)).toHaveLength(5);
    const sampleStats = await Promise.all(seed.statIds.map(id => ctx.db.get(id)));
    expect(new Set(sampleStats.map(row => row?.day)).size).toBe(14);
    expect(seed.templateIds).toHaveLength(6);
    const campaign = (await ctx.db.get(seed.campaignIds[0]))!;
    const { _id, _creationTime, ...fields } = campaign;
    void _id;
    void _creationTime;
    const adoptedTemplate = seed.templateIds[0];
    const campaignId = await ctx.db.insert("campaigns", {
      ...fields, name: campaign.name, createdBy: owner.id, status: "draft",
      message: { ...fields.message, templateId: adoptedTemplate },
    });
    const tagId = seed.tagIds[0];
    await ctx.db.insert("contactTags", { businessId, contactId: realContact, tagId });
    await ctx.db.patch(realContact, { tagIds: [tagId] });
    const tag = (await ctx.db.get(tagId))!;
    await ctx.db.patch(tagId, { contactCount: tag.contactCount + 1 });
    return { seed, adoptedTemplate, campaignId, tagId };
  });

  expect(await owner.as.mutation(api.workspace.demo.clear, args)).toEqual({ changed: true });
  expect(await owner.as.mutation(api.workspace.demo.clear, args)).toEqual({ changed: false });
  expect(await owner.as.query(api.workspace.demo.overview, args)).toBeNull();
  const contactsAfterClear = await owner.as.query(api.contacts.queries.list, {
    ...args, paginationOpts: { numItems: 1, cursor: null },
  });
  expect(contactsAfterClear.page.map(contact => contact._id)).toEqual([realContact]);
  expect((await owner.as.query(api.inbox.queries.list, { ...args, ...page })).page.map(row => row.conversation._id))
    .toEqual([realConversation]);
  await t.run(async ctx => {
    const { seed, adoptedTemplate, campaignId, tagId } = artifacts;
    expect(await ctx.db.get(realContact)).toMatchObject({ firstName: "Existing customer", tagIds: [tagId], isSample: false });
    expect(await ctx.db.get(campaignId)).toMatchObject({ message: { templateId: adoptedTemplate } });
    expect(await ctx.db.get(adoptedTemplate)).not.toBeNull();
    expect(await ctx.db.get(tagId)).toMatchObject({ contactCount: 1 });
    expect(await ctx.db.get(seed.templateIds[1])).toBeNull();
    expect(await ctx.db.get(seed.campaignIds[0])).toBeNull();
    expect(await ctx.db.get(seed.messageIds[0])).toBeNull();
    expect(await ctx.db.get(seed.taskIds[0])).toBeNull();
    expect(await ctx.db.get(seed.conversionIds[0])).toBeNull();
    expect(await ctx.db.get(seed.statIds[0])).toBeNull();
    expect(await readStats(ctx, { ...args, metric: "messages_sent", dim: "all", fromDay: day, toDay: day }))
      .toEqual([{ day, count: 7, sum: 0 }]);
    const usage = await ctx.db.query("businessUsage").withIndex("by_business", q => q.eq("businessId", businessId)).first();
    expect(usage?.contactCount).toBe(1);
  });

  expect(await owner.as.mutation(api.workspace.demo.load, args)).toEqual({ changed: true });
  const reloaded = await owner.as.query(api.inbox.queries.list, { ...args, ...page });
  expect(reloaded.page.filter(row => row.contact.isSample)).toHaveLength(8);
  expect(reloaded.page.every(row => !artifacts.seed.conversationIds.includes(row.conversation._id))).toBe(true);
});

test("only workspace managers can change the seed, and sample messages use the demo channel", async () => {
  const t = setupConvex();
  const owner = await createUser(t, "demo-manager@example.invalid");
  const agent = await createUser(t, "demo-agent@example.invalid");
  const outsider = await createUser(t, "demo-outsider@example.invalid");
  const { businessId } = await createWorkspace(t, owner);
  const args = { businessId };
  await addMember(t, businessId, agent, "agent");
  await expectAppError(agent.as.mutation(api.workspace.demo.load, args), "FORBIDDEN");
  await owner.as.mutation(api.workspace.demo.load, args);
  await expectAppError(agent.as.mutation(api.workspace.demo.clear, args), "FORBIDDEN");
  await expectAppError(outsider.as.query(api.workspace.demo.overview, args), "NOT_FOUND");

  const { conversationId, demoId, liveId } = await t.run(async ctx => {
    const seed = (await ctx.db.query("demoSeeds").withIndex("by_business", q => q.eq("businessId", businessId)).unique())!;
    const channel = (await ctx.db.query("channels").withIndex("by_business_type", q => q.eq("businessId", businessId).eq("type", "sms")).first())!;
    const { _id, _creationTime, ...fields } = channel;
    void _creationTime;
    await ctx.db.patch(_id, { isDefault: false });
    const liveId = await ctx.db.insert("channels", { ...fields, provider: "bachs", isDefault: true });
    return { conversationId: seed.conversationIds[2], demoId: _id, liveId };
  });
  const panel = await agent.as.query(api.inbox.queries.contactPanel, { ...args, conversationId });
  expect(panel.channels.find(channel => channel.type === "sms")).toMatchObject({ id: demoId, demo: true });
  const response = await agent.as.mutation(api.inbox.mutations.sendMessage, {
    ...args, conversationId, channel: "sms", body: "Thanks for trying the demo.",
  });
  const queued = await t.run(ctx => ctx.db.get(response.messageId));
  expect(queued?.channelId).toBe(demoId);

  // Even a queued message with a live channel cannot reach a provider for a sample contact.
  const otherMessage: Id<"messages"> = await t.run(async ctx => {
    const { _id, _creationTime, ...fields } = queued!;
    void _id;
    void _creationTime;
    return ctx.db.insert("messages", { ...fields, channelId: liveId, status: "queued" });
  });
  expect(await t.mutation(internal.messaging.internal.claim, { messageId: otherMessage })).toBeNull();
  expect(await t.run(ctx => ctx.db.get(otherMessage))).toMatchObject({ status: "failed", failureReason: "channel_disconnected" });
});