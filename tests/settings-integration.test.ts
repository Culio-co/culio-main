import { expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { MINUTE } from "../convex/lib/time";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex } from "./helpers/workspace";

async function setup() {
  const t = setupConvex();
  const owner = await createUser(t, "settings-owner@example.invalid");
  const agent = await createUser(t, "settings-agent@example.invalid");
  const invited = await createUser(t, "settings-invitee@example.invalid");
  const other = await createUser(t, "settings-other@example.invalid");
  const workspace = await createWorkspace(t, owner);
  await addMember(t, workspace.businessId, agent, "agent");
  return { t, owner, agent, invited, other, ...workspace };
}

test("settings require workspace permission, audit updates, and enforce limits", async () => {
  const { t, owner, agent, other, businessId, branchId } = await setup();
  const scope = { businessId };
  for (const query of [api.workspace.settings.get, api.workspace.branchSettings.list, api.workspace.team.members, api.workspace.team.invites]) {
    await expectAppError(agent.as.query(query, scope), "FORBIDDEN");
    await expectAppError(other.as.query(query, scope), "NOT_FOUND");
  }
  const fields = { ...scope, name: "Studio profile", industry: "Beauty", country: "GH", city: "Accra", timezone: "Africa/Accra",
    currency: "GHS", website: "https://example.invalid", socials: { instagram: "https://example.invalid/studio" }, brandColor: "#abcdef" };
  await expectAppError(agent.as.mutation(api.workspace.settings.updateBusiness, fields), "FORBIDDEN");
  await expectAppError(owner.as.mutation(api.workspace.settings.updateBusiness, { ...fields, website: "javascript:void(0)" }), "VALIDATION");
  await owner.as.mutation(api.workspace.settings.updateBusiness, fields);
  const branch = { ...scope, name: "Main Studio", address: "High Street", phone: "+12025550101", openingHours: [],
    memberIds: [] };
  await expectAppError(owner.as.mutation(api.workspace.branchSettings.save, branch), "PLAN_LIMIT");
  await owner.as.mutation(api.workspace.branchSettings.save, { ...branch, branchId });
  await expectAppError(owner.as.mutation(api.workspace.branchSettings.archive, { ...scope, branchId }), "VALIDATION");
  await owner.as.mutation(api.workspace.settings.updateMessagingSettings, {
    ...scope, sendWindowStart: "09:00", sendWindowEnd: "18:00", quietHoursEnabled: false, timezoneMode: "contact",
    defaultOptOutText: "Reply STOP.", language: "en", followUpSlaMinutes: 45, requireCampaignApproval: true, pauseAutomationOnAgentReply: false,
  });
  expect(await owner.as.query(api.workspace.settings.get, scope)).toMatchObject({
    business: { name: "Studio profile", currency: "GHS" }, settings: { messaging: { followUpSlaMinutes: 45, quietHoursEnabled: false } },
  });
  expect((await t.run(ctx => ctx.db.query("auditLog").collect())).map(row => row.action)).toEqual(expect.arrayContaining([
    "settings.business_updated", "branch.updated", "settings.messaging_updated",
  ]));
});

test("invitations reserve a seat, rotate their token, verify the email and redeem only once", async () => {
  vi.useFakeTimers();
  const old = process.env.SITE_URL;
  try {
    process.env.SITE_URL = "https://example.invalid";
    const { t, owner, invited, other, businessId, branchId } = await setup();
    const unverified = await createUser(t, "settings-unverified@example.invalid", { verified: false });
    const unseated = { businessId, email: invited.email, role: "agent" as const, branchIds: [branchId] };
    await expectAppError(owner.as.mutation(api.workspace.team.invite, unseated), "PLAN_LIMIT");
    await t.run(ctx => ctx.db.insert("billing", { userId: owner.id, plan: "culio", status: "active",
      currentPeriodEnd: Date.now() + 30 * MINUTE, cancelAtPeriodEnd: false, eventCreatedAt: 0, updatedAt: Date.now() }));
    const inviteId = await owner.as.mutation(api.workspace.team.invite, unseated);
    await expectAppError(owner.as.mutation(api.workspace.team.invite, unseated), "CONFLICT");
    await expectAppError(owner.as.mutation(api.workspace.team.resendInvite, { businessId, inviteId }), "RATE_LIMITED");
    const tokens = async () => (await t.run(ctx => ctx.db.system.query("_scheduled_functions").collect()))
      .filter(row => row.name.includes("workspace/team:sendInvite")).map(row => (row.args[0] as { token: string }).token);
    const [original] = await tokens();
    await t.run(ctx => ctx.db.patch(inviteId, { lastSentAt: Date.now() - 2 * MINUTE }));
    await owner.as.mutation(api.workspace.team.resendInvite, { businessId, inviteId });
    const token = (await tokens()).find(value => value !== original)!;
    expect(token).toHaveLength(72);
    expect(await owner.as.query(api.workspace.team.invites, { businessId })).toEqual([
      expect.objectContaining({ _id: inviteId, email: invited.email, status: "pending" }),
    ]);
    expect(await invited.as.query(api.workspace.queries.current, {})).toMatchObject({ active: null });
    await expectAppError(t.mutation(api.workspace.team.acceptInvite, { token }), "UNAUTHENTICATED");
    await expectAppError(unverified.as.mutation(api.workspace.team.acceptInvite, { token }), "FORBIDDEN");
    await expectAppError(other.as.mutation(api.workspace.team.acceptInvite, { token }), "FORBIDDEN");
    await expectAppError(invited.as.mutation(api.workspace.team.acceptInvite, { token: original }), "NOT_FOUND");
    const stored = await t.run(ctx => ctx.db.get(inviteId));
    expect(stored?.tokenHash).toHaveLength(64);
    expect(stored?.tokenHash).not.toBe(token);
    expect(await t.query(internal.workspace.team.deliveryData, { inviteId, tokenHash: stored!.tokenHash })).toMatchObject({ email: invited.email });
    const accepted = await Promise.allSettled([
      invited.as.mutation(api.workspace.team.acceptInvite, { token }),
      invited.as.mutation(api.workspace.team.acceptInvite, { token }),
    ]);
    expect(accepted.filter(row => row.status === "fulfilled")).toHaveLength(1);
    expect(await invited.as.query(api.workspace.queries.current, {})).toMatchObject({ active: { business: { _id: businessId } } });
    expect((await owner.as.query(api.notifications.queries.recent, { businessId })).items)
      .toContainEqual(expect.objectContaining({ type: "member_joined", body: invited.name }));
  } finally {
    if (old === undefined) delete process.env.SITE_URL;
    else process.env.SITE_URL = old;
    vi.useRealTimers();
  }
});

test("role changes take effect on the next request, team removal unassigns, and the owner is protected", async () => {
  const { t, owner, agent, businessId } = await setup();
  const members = await owner.as.query(api.workspace.team.members, { businessId });
  const ownerId = members.find(row => row.userId === owner.id)!._id;
  const memberId = members.find(row => row.userId === agent.id)!._id;
  await expectAppError(owner.as.mutation(api.workspace.team.remove, { businessId, memberId: ownerId }), "FORBIDDEN");
  await owner.as.mutation(api.workspace.team.changeRole, { businessId, memberId, role: "admin", branchIds: [] });
  expect(await agent.as.query(api.workspace.team.members, { businessId })).toHaveLength(2);
  await owner.as.mutation(api.workspace.team.changeRole, { businessId, memberId, role: "agent", branchIds: [] });
  await expectAppError(agent.as.query(api.workspace.team.members, { businessId }), "FORBIDDEN");
  const contactId = await owner.as.mutation(api.contacts.mutations.create, { businessId, phone: "+12025550188", fields: {} });
  const conversationId = await owner.as.mutation(api.inbox.mutations.startConversation, { businessId, contactId, channel: "sms" });
  await t.run(ctx => ctx.db.patch(conversationId, { assigneeUserId: agent.id }));
  expect(await owner.as.query(api.workspace.team.removalImpact, { businessId, memberId })).toEqual({ count: 1, capped: false });
  await owner.as.mutation(api.workspace.team.remove, { businessId, memberId });
  expect((await t.run(ctx => ctx.db.get(conversationId)))?.assigneeUserId).toBeNull();
  await expectAppError(agent.as.query(api.workspace.team.members, { businessId }), "NOT_FOUND");
});

test("suppression tools are permission scoped and preserve consent when a list entry is removed", async () => {
  const { t, owner, agent, other, businessId } = await setup();
  const scope = { businessId };
  const paginationOpts = { numItems: 10, cursor: null };
  const input = { ...scope, phone: "+12025550191", channel: "all" as const };
  await expectAppError(agent.as.mutation(api.workspace.suppressions.add, input), "FORBIDDEN");
  await expectAppError(other.as.query(api.workspace.suppressions.list, { ...scope, phone: "", paginationOpts }), "NOT_FOUND");
  const contactId = await owner.as.mutation(api.contacts.mutations.create, { ...scope, phone: input.phone, fields: {} });
  await owner.as.mutation(api.workspace.settings.updateConsentSettings, { ...scope, optOutKeywords: ["stop", "cancel", "STOP"],
    consentSources: ["manual"], importRequiresConsent: true, doubleOptIn: true, marketingRequiresExplicitConsent: true });
  await owner.as.mutation(api.workspace.suppressions.add, input);
  expect((await t.run(ctx => ctx.db.get(contactId)))?.consent.status).toBe("do_not_message");
  const result = await owner.as.query(api.workspace.suppressions.list, { ...scope, phone: "+1202", paginationOpts });
  expect(result.page).toHaveLength(1);
  const suppressionId = result.page[0]._id;
  await expectAppError(owner.as.mutation(api.workspace.suppressions.remove, { ...scope, suppressionId, reason: " " }), "VALIDATION");
  await owner.as.mutation(api.workspace.suppressions.remove, { ...scope, suppressionId, reason: "Confirmed data correction" });
  expect(await t.run(ctx => ctx.db.get(contactId))).toMatchObject({ consent: { status: "do_not_message" }, optOut: {} });
  const range = { ...scope, from: 0, to: Date.now() + MINUTE, paginationOpts };
  const log = await owner.as.query(api.workspace.suppressions.suppressionAudit, { ...range, action: "suppression.removed" });
  expect(log.page).toHaveLength(1);
  expect(log.page[0].metadata.reason).toBe("Confirmed data correction");
  expect((await owner.as.query(api.workspace.suppressions.consentAudit, { ...range, status: "do_not_message" })).page).toHaveLength(1);
});
