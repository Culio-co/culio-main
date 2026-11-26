import { beforeAll, describe, expect, test } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { contactSearchText } from "../convex/core/contacts";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex, type TestConvex, type TestUser } from "./helpers/workspace";

function fixture(t: TestConvex, businessId: Id<"businesses">, owner: TestUser, count: number) {
  return t.run(async ctx => {
    const now = Date.now();
    const timestamps = { createdAt: now, updatedAt: now };
    const groups = [];
    for (let i = 0; i < count; i++) {
      const archived = i === 0;
      const phone = "+23324123456" + i;
      const firstName = "Orchid";
      const lastName = String(i);
      const contact = await ctx.db.insert("contacts", {
        businessId, firstName, lastName, phone, searchText: contactSearchText({ firstName, lastName, phone }),
        sms: "yes", whatsapp: "yes", tagIds: [], lifecycleStage: "customer", ownerUserId: null,
        consent: { status: "granted" }, optOut: {}, source: "manual", customFields: {}, isSample: false,
        deletedAt: archived ? now : undefined, ...timestamps,
      });
      const conversation = await ctx.db.insert("conversations", {
        businessId, contactId: contact, status: "open", assigneeUserId: null, lastChannel: "sms",
        lastMessageAt: now, lastMessagePreview: "Private message", lastMessageDirection: "inbound",
        unreadCount: 1, needsReply: true, createdAt: now,
      });
      const campaign = await ctx.db.insert("campaigns", {
        businessId, name: "Orchid campaign " + i, goal: "promo", status: "draft", builderStep: 0,
        audience: { type: "segment" }, channelStrategy: "sms_only", fallbackAfterMinutes: 0,
        message: { body: "Private campaign copy", variableDefaults: {} }, confirmations: { consent: false, smsOptOut: false },
        creditsReserved: 0, createdBy: owner.id, ...timestamps,
      });
      const template = await ctx.db.insert("templates", {
        businessId, name: "Orchid template " + i, category: "promo", channel: "sms", language: "en",
        body: "Private template copy", variables: [], buttons: [], status: archived ? "archived" : "draft",
        createdBy: owner.id, ...timestamps,
      });
      const segment = await ctx.db.insert("segments", {
        businessId, name: "Orchid segment " + i, type: "static", rules: { match: "all", include: [], exclude: [] },
        contactCount: 0, countStatus: "fresh", archivedAt: archived ? now : undefined, createdBy: owner.id, ...timestamps,
      });
      const automation = await ctx.db.insert("automations", {
        businessId, name: "Orchid automation " + i, category: "follow_up", status: archived ? "archived" : "draft",
        triggerType: "manual", triggerConfig: {}, graph: { nodes: [], edges: [] }, version: 1,
        settings: { reentry: "never", respectQuietHours: true }, createdBy: owner.id, ...timestamps,
      });
      groups.push({
        contacts: contact, conversations: conversation, campaigns: campaign, templates: template,
        segments: segment, automations: automation,
      });
    }
    return groups;
  });
}

describe("workspace global search", () => {
  const t = setupConvex();
  let businessId: Id<"businesses">;
  let owner: TestUser;
  let agent: TestUser;
  let analyst: TestUser;
  let stranger: TestUser;
  let unverified: TestUser;
  let local: Awaited<ReturnType<typeof fixture>>;
  let other: Awaited<ReturnType<typeof fixture>>;

  beforeAll(async () => {
    owner = await createUser(t, "owner@search.test");
    agent = await createUser(t, "agent@search.test");
    analyst = await createUser(t, "analyst@search.test");
    stranger = await createUser(t, "stranger@search.test");
    unverified = await createUser(t, "unverified@search.test", { verified: false });
    ({ businessId } = await createWorkspace(t, owner));
    const second = await createWorkspace(t, owner);
    await addMember(t, businessId, agent, "agent");
    await addMember(t, businessId, analyst, "analyst");
    await addMember(t, businessId, unverified, "agent");
    local = await fixture(t, businessId, owner, 8);
    other = await fixture(t, second.businessId, owner, 2);
  });

  test("returns at most five relevant rows per group and omits other workspaces and inactive records", async () => {
    const results = await owner.as.query(api.search.queries.global, { businessId, q: "  Orchid  " });
    for (const group of Object.keys(results) as Array<keyof typeof results>) {
      const ids = results[group].map(row => row._id);
      expect(ids).toHaveLength(5);
      const eligible = group === "campaigns" ? local : local.slice(1);
      expect(ids.every(id => eligible.some(row => row[group] === id))).toBe(true);
      expect(ids.some(id => other.some(row => row[group] === id))).toBe(false);
    }
    expect(results.conversations[0]).toEqual({ _id: expect.any(String), label: expect.stringContaining("Orchid"), detail: "SMS" });
    expect(results.templates[0]).toEqual({ _id: expect.any(String), label: expect.stringContaining("Orchid template") });
  });

  test("requires verified membership and applies destination permissions before searching", async () => {
    const args = { businessId, q: "Orchid" };
    await expectAppError(t.query(api.search.queries.global, args), "UNAUTHENTICATED");
    await expectAppError(unverified.as.query(api.search.queries.global, args), "FORBIDDEN");
    await expectAppError(stranger.as.query(api.search.queries.global, { ...args, q: "" }), "NOT_FOUND");
    const agentResults = await agent.as.query(api.search.queries.global, args);
    expect(agentResults.contacts).toHaveLength(5);
    expect(agentResults.conversations).toHaveLength(5);
    expect(agentResults).toMatchObject({ campaigns: [], templates: [], segments: [], automations: [] });
    const analystResults = await analyst.as.query(api.search.queries.global, args);
    expect(analystResults.contacts).toHaveLength(5);
    expect(analystResults).toMatchObject({ conversations: [], campaigns: [], templates: [], segments: [], automations: [] });
  });

  test("handles blank and punctuation-only terms and finds a contact by national phone number", async () => {
    for (const q of ["", "  ", "!+—"]) {
      const result = await owner.as.query(api.search.queries.global, { businessId, q });
      expect(Object.values(result).every(group => !group.length)).toBe(true);
    }
    const result = await owner.as.query(api.search.queries.global, { businessId, q: "024 123 4561" });
    expect(result.contacts).toEqual([{ _id: local[1].contacts, label: "Orchid 1", detail: "+233241234561" }]);
    expect(result.conversations.map(row => row._id)).toEqual([local[1].conversations]);
  });
});
