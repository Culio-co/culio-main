import { expect, test, vi } from "vitest";
import { api, components, internal } from "../convex/_generated/api";
import { HOUR } from "../convex/lib/time";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex } from "./helpers/workspace";

async function setup() {
  const t = setupConvex();
  const owner = await createUser(t, "settings-ii-owner@example.invalid");
  const admin = await createUser(t, "settings-ii-admin@example.invalid");
  const agent = await createUser(t, "settings-ii-agent@example.invalid");
  const outsider = await createUser(t, "settings-ii-outsider@example.invalid");
  const workspace = await createWorkspace(t, owner);
  await addMember(t, workspace.businessId, admin, "admin");
  await addMember(t, workspace.businessId, agent, "agent");
  return { t, owner, admin, agent, outsider, ...workspace };
}

test("custom field keys and types stay stable, choices stay valid, and archive preserves existing values", async () => {
  const { t, owner, admin, agent, outsider, businessId } = await setup();
  const fields = api.workspace.customFields;
  const input = { businessId, key: "service", label: "Service", type: "select" as const, options: ["A", "B"] };
  await expectAppError(outsider.as.query(fields.list, { businessId }), "NOT_FOUND");
  await expectAppError(agent.as.mutation(fields.create, input), "FORBIDDEN");
  await expectAppError(owner.as.mutation(fields.create, input), "PLAN_LIMIT");
  await t.run(ctx => ctx.db.insert("billing", { userId: owner.id, plan: "enterprise", status: "active",
    currentPeriodEnd: Date.now() + HOUR, cancelAtPeriodEnd: false, eventCreatedAt: 0, updatedAt: Date.now() }));
  const fieldId = await admin.as.mutation(fields.create, input);
  await expectAppError(owner.as.mutation(fields.create, { ...input, key: "SERVICE" }), "CONFLICT");
  await expectAppError(owner.as.mutation(fields.update, { businessId, fieldId, label: "Service type", options: ["B"] }), "VALIDATION");
  await owner.as.mutation(fields.update, { businessId, fieldId, label: "Service type", options: ["A", "B", "C"] });
  const contactId = await owner.as.mutation(api.contacts.mutations.create, {
    businessId, phone: "+12025550125", fields: { customFields: { service: "A" } },
  });
  await owner.as.mutation(fields.archive, { businessId, fieldId });
  await expectAppError(owner.as.mutation(fields.create, input), "CONFLICT");
  expect((await owner.as.query(fields.list, { businessId }))[0]).toMatchObject({
    key: "service", label: "Service type", type: "select", archivedAt: expect.any(Number),
  });
  expect((await owner.as.query(api.contacts.queries.filterOptions, { businessId })).customFields).toHaveLength(0);
  expect((await t.run(ctx => ctx.db.get(contactId)))?.customFields).toEqual({ service: "A" });
});

test("session revocation keeps the current session and touches neither another account nor its audit log", async () => {
  const { t, owner, agent, outsider, businessId } = await setup();
  const now = Date.now();
  const record = await t.mutation(components.betterAuth.adapter.create, {
    input: { model: "session", data: { userId: owner.id, token: "other-tier-session", expiresAt: now + HOUR, createdAt: now, updatedAt: now } },
  });
  const other = t.withIdentity({ subject: owner.id, sessionId: record._id });
  const args = { businessId };
  expect(await other.query(api.workspace.security.account, args)).toMatchObject({ role: "owner" });
  await expectAppError(agent.as.mutation(api.workspace.security.revokeOtherSessions, args), "FORBIDDEN");
  await expectAppError(outsider.as.query(api.workspace.security.recentAudit, { ...args, paginationOpts: { numItems: 10, cursor: null } }), "NOT_FOUND");
  expect(await owner.as.mutation(api.workspace.security.revokeOtherSessions, args)).toBe(1);
  await expectAppError(other.query(api.workspace.security.account, args), "UNAUTHENTICATED");
  expect(await owner.as.query(api.workspace.security.account, args)).toMatchObject({ role: "owner" });
  expect((await owner.as.query(api.workspace.security.recentAudit, { ...args, paginationOpts: { numItems: 10, cursor: null } })).page[0].action)
    .toBe("security.sessions_revoked");
});

test("conversation CSV jobs are workspace- and requester-scoped and publish an expiring download", async () => {
  vi.useFakeTimers();
  try {
    const { t, owner, admin, outsider, businessId } = await setup();
    const foreign = await createWorkspace(t, outsider);
    const open = async (user: typeof owner, workspace: typeof businessId, phone: string) => {
      const contactId = await user.as.mutation(api.contacts.mutations.create, { businessId: workspace, phone, fields: { firstName: "=unsafe formula" } });
      return user.as.mutation(api.inbox.mutations.startConversation, { businessId: workspace, contactId, channel: "sms" });
    };
    const conversationId = await open(owner, businessId, "+12025550126");
    await open(outsider, foreign.businessId, "+12025550127");
    const jobId = await owner.as.mutation(api.workspace.data.startConversationExport, { businessId });
    expect(await owner.as.mutation(api.workspace.data.startConversationExport, { businessId })).toBe(jobId);
    expect((await t.query(internal.workspace.data.readConversations, { jobId, cursor: null })).rows).toEqual([
      expect.arrayContaining([conversationId, "=unsafe formula", "+12025550126"]),
    ]);
    await t.action(internal.workspace.data.exportConversations, { jobId });
    const params = { businessId, reference: jobId };
    expect(await owner.as.query(api.workspace.data.conversationExportStatus, params)).toMatchObject({ status: "ready", count: 1, url: expect.any(String) });
    expect(await admin.as.query(api.workspace.data.conversationExportStatus, params)).toBeNull();
    await expectAppError(outsider.as.query(api.workspace.data.conversationExportStatus, params), "NOT_FOUND");
    const row = await t.run(ctx => ctx.db.get(jobId));
    const file = await t.run(ctx => ctx.db.system.get(row!.file!));
    expect(file?.contentType).toContain("text/csv");
    expect((await owner.as.query(api.notifications.queries.recent, { businessId })).items[0].href)
      .toBe("/dashboard/settings/data?conversationExport=" + jobId);
    await t.mutation(internal.workspace.data.expire, { jobId });
    expect(await owner.as.query(api.workspace.data.conversationExportStatus, params)).toBeNull();
    expect(await t.run(ctx => ctx.db.system.get(row!.file!))).toBeNull();
  } finally { vi.useRealTimers(); }
});

test("only the owner can request deletion, with typed confirmation and no destructive deletion", async () => {
  vi.useFakeTimers();
  try {
    const { t, owner, admin, businessId, smsChannelId } = await setup();
    const business = await t.run(ctx => ctx.db.get(businessId));
    const confirmation = "DELETE " + business!.name;
    const request = api.workspace.deletion.request;
    await expectAppError(admin.as.mutation(request, { businessId, confirmation }), "FORBIDDEN");
    await expectAppError(owner.as.mutation(request, { businessId, confirmation: "delete" }), "VALIDATION");
    const contactId = await owner.as.mutation(api.contacts.mutations.create, {
      businessId, phone: "+12025550128", fields: {}, consent: { status: "granted", source: "manual" },
    });
    const conversationId = await owner.as.mutation(api.inbox.mutations.startConversation, { businessId, contactId, channel: "sms" });
    const queued = await owner.as.mutation(api.inbox.mutations.sendMessage, { businessId, conversationId, channel: "sms", body: "Pending demo send" });
    await owner.as.mutation(request, { businessId, confirmation });
    expect(await t.mutation(internal.messaging.internal.claim, { messageId: queued.messageId })).toBeNull();
    expect(await t.run(ctx => ctx.db.get(queued.messageId))).toMatchObject({ status: "failed", channelId: smsChannelId, failureReason: "cancelled" });
    await owner.as.mutation(request, { businessId, confirmation });
    expect(await t.run(ctx => ctx.db.get(contactId))).not.toBeNull();
    expect(await owner.as.query(api.workspace.queries.current, {})).toMatchObject({
      active: { business: { deletionNoticeStatus: "pending" } },
    });
    await expectAppError(owner.as.mutation(api.workspace.data.startConversationExport, { businessId }), "CONFLICT");
    await expectAppError(admin.as.mutation(api.contacts.mutations.create, { businessId, phone: "+12025550129", fields: {} }), "CONFLICT");
    await owner.as.mutation(api.workspace.mutations.setActiveBusiness, { businessId });
    const scheduled = await t.run(ctx => ctx.db.system.query("_scheduled_functions").collect());
    expect(scheduled.filter(row => row.name.includes("workspace/deletion:emailSupport"))).toHaveLength(1);
  } finally { vi.useRealTimers(); }
});
