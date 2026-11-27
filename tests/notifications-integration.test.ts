import { expect, test } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { META_PROVIDER } from "../convex/messaging/providers/metaCloud";
import { notify, preferences } from "../convex/notifications/lib";
import { consumeAlertCommand } from "../convex/notifications/whatsappLink";
import { activateMember } from "../convex/workspace/members";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex } from "./helpers/workspace";

test("notification history, scoped reads, defaults and email batching", async () => {
  const t = setupConvex();
  const owner = await createUser(t, "notification-owner@example.invalid");
  const agent = await createUser(t, "notification-agent@example.invalid");
  const { businessId } = await createWorkspace(t, owner);
  await addMember(t, businessId, agent, "agent");
  const args = { businessId };
  const { choices } = await agent.as.query(api.notifications.queries.settings, args);
  expect(choices.filter(choice => choice.email).map(choice => choice.kind).sort()).toEqual(
    ["automation_failure", "billing_issue", "low_sms_credits", "template_rejected"],
  );
  expect(choices.every(choice => choice.inApp && !choice.whatsapp)).toBe(true);
  await agent.as.mutation(api.notifications.mutations.setPreference, {
    ...args, kind: "billing_issue", channel: "inApp", enabled: false,
  });

  const emit = (title: string) => t.run(ctx => notify(ctx, {
    ...args, to: { userIds: [owner.id, agent.id] }, type: "billing_issue", title, href: "/dashboard/billing",
  }));
  await emit("First");
  await emit("Second");
  const unread = await owner.as.query(api.notifications.queries.list, {
    ...args, unreadOnly: true, paginationOpts: { numItems: 1, cursor: null },
  });
  expect(unread.page[0]).toMatchObject({ title: "Second", unread: true });
  expect(unread.isDone).toBe(false);
  const next = await owner.as.query(api.notifications.queries.list, {
    ...args, unreadOnly: true, paginationOpts: { numItems: 1, cursor: unread.continueCursor },
  });
  expect(next.page[0]).toMatchObject({ title: "First", unread: true });
  const notificationId = unread.page[0]._id;
  await expectAppError(agent.as.mutation(api.notifications.mutations.markRead, { ...args, notificationId }), "NOT_FOUND");
  const another = await createWorkspace(t, owner);
  await expectAppError(owner.as.mutation(api.notifications.mutations.markRead, { businessId: another.businessId, notificationId }), "NOT_FOUND");
  await owner.as.mutation(api.notifications.mutations.markRead, { ...args, notificationId });
  expect(await owner.as.query(api.notifications.queries.recent, args)).toMatchObject({ unread: 1 });
  await owner.as.mutation(api.notifications.mutations.markAllRead, args);
  expect(await owner.as.query(api.notifications.queries.recent, args)).toMatchObject({ unread: 0 });
  await emit("Arrived later");
  expect(await owner.as.query(api.notifications.queries.recent, args)).toMatchObject({ unread: 1 });
  expect(await agent.as.query(api.notifications.queries.recent, args)).toMatchObject({ unread: 0 });
  const digest = await t.run(ctx => preferences(ctx, businessId, agent.id));
  expect(digest?.emailDigest).toEqual({ count: 3, titles: ["First", "Second", "Arrived later"] });
  const scheduled = await t.run(ctx => ctx.db.system.query("_scheduled_functions").collect());
  expect(scheduled.filter(row => row.name.includes("notifications/delivery:flush"))).toHaveLength(2);
});

test("WhatsApp verification binds the sender, channel, and workspace", async () => {
  const t = setupConvex();
  const owner = await createUser(t, "notification-whatsapp@example.invalid");
  const { businessId, whatsappChannelId } = await createWorkspace(t, owner);
  const other = await createWorkspace(t, owner);
  await t.run(async ctx => {
    for (const id of [whatsappChannelId, other.whatsappChannelId])
      await ctx.db.patch(id, { provider: META_PROVIDER, phoneNumber: "+12025550199" });
  });
  const toggle = { businessId, kind: "hot_lead", channel: "whatsapp", enabled: true } as const;
  await expectAppError(owner.as.mutation(api.notifications.mutations.setPreference, toggle), "VALIDATION");
  const { url } = await owner.as.mutation(api.notifications.mutations.startWhatsappVerification, { businessId, phone: "+12025550123" });
  const body = new URL(url).searchParams.get("text")!;
  const receive = (id: typeof whatsappChannelId, phone: string) => t.run(async ctx =>
    consumeAlertCommand(ctx, (await ctx.db.get(id))!, phone, body, Date.now()));
  await receive(other.whatsappChannelId, "+12025550123");
  await receive(whatsappChannelId, "+12025550124");
  expect((await owner.as.query(api.notifications.queries.settings, { businessId })).whatsapp).toBeNull();
  await receive(whatsappChannelId, "+12025550123");
  expect((await owner.as.query(api.notifications.queries.settings, { businessId })).whatsapp).toMatchObject({ phone: "+12025550123" });
  await owner.as.mutation(api.notifications.mutations.setPreference, toggle);
  await owner.as.mutation(api.notifications.mutations.unlinkWhatsapp, { businessId });
  await receive(whatsappChannelId, "+12025550123");
  expect((await owner.as.query(api.notifications.queries.settings, { businessId })).whatsapp).toBeNull();
  expect((await t.run(ctx => preferences(ctx, businessId, owner.id)))?.prefs.hot_lead.whatsapp).toBe(false);
});

test("usage thresholds and team activation notify once until the state changes", async () => {
  const t = setupConvex();
  const owner = await createUser(t, "notification-usage@example.invalid");
  const agent = await createUser(t, "notification-team@example.invalid");
  const { businessId } = await createWorkspace(t, owner);
  await t.run(async ctx => {
    const fields = { businessId, email: agent.email, name: agent.name, userId: agent.id,
      role: "agent" as const, branchIds: [], createdAt: Date.now() };
    await activateMember(ctx, fields);
    await activateMember(ctx, fields);
    const usage = await ctx.db.query("businessUsage").withIndex("by_business", q => q.eq("businessId", businessId)).unique();
    await ctx.db.patch(usage!._id, { contactCount: 99999, smsCreditBalance: 5 });
  });
  await t.mutation(internal.plans.internal.usageSweep, { cursor: null });
  await t.mutation(internal.plans.internal.usageSweep, { cursor: null });
  const { items } = await owner.as.query(api.notifications.queries.recent, { businessId });
  expect(items.filter(item => item.type === "usage_limit" && item.title.includes("contacts"))).toHaveLength(1);
  expect(items.filter(item => item.type === "low_sms_credits")).toHaveLength(1);
  expect(items.filter(item => item.type === "member_joined")).toHaveLength(1);
});
