import { afterEach, describe, expect, test, vi } from "vitest";
import type { Id } from "../convex/_generated/dataModel";
import {
  optInContact, optOutContact, patchContact, setConsent, setTags, softDeleteContact, upsertContactByPhone,
} from "../convex/core/contacts";
import { appendMessage, getOrCreateConversation, WHATSAPP_WINDOW_MS } from "../convex/core/conversations";
import {
  bumpEntityStat, bumpStat, NUM_SHARDS, readEntityStats, readStats, recordEvent, rollupsFor,
} from "../convex/core/events";
import { can, PERMISSIONS, ROLES, type Permission, type Role } from "../convex/core/permissions";
import { audit, requireMember, requirePermission, requireUser, type Actor } from "../convex/core/tenancy";
import {
  debitSmsCredits, getUsage, grantSmsCredits, readUsage, releaseSmsCredits, reserveSmsCredits, settleReservation,
} from "../convex/core/usage";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex } from "./helpers/workspace";

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const system: Actor = { type: "system" };

async function insertCampaign(t: ReturnType<typeof setupConvex>, businessId: Id<"businesses">, createdBy: string) {
  return t.run(ctx => ctx.db.insert("campaigns", {
    businessId, name: "Promo", goal: "promo", status: "running", builderStep: 6, audience: { type: "contacts" },
    channelStrategy: "sms_only", fallbackAfterMinutes: 0, message: { body: "Hi", variableDefaults: {} },
    confirmations: { consent: true, smsOptOut: true }, creditsReserved: 0, createdBy, createdAt: 0, updatedAt: 0,
  }));
}

async function workspace() {
  const t = setupConvex();
  const owner = await createUser(t, "owner@example.com");
  const ws = await createWorkspace(t, owner);
  return { t, owner, ...ws };
}

describe("tenancy", () => {
  test("members resolve their membership; non-members get NOT_FOUND", async () => {
    const { t, owner, businessId } = await workspace();
    const membership = await owner.as.run(ctx => requireMember(ctx, businessId));
    expect(membership.member.role).toBe("owner");
    expect(membership.business._id).toBe(businessId);
    expect(membership.user._id).toBe(owner.id);

    const stranger = await createUser(t, "stranger@example.com");
    const data = await expectAppError(stranger.as.run(ctx => requireMember(ctx, businessId)), "NOT_FOUND");
    expect(String(data.message)).not.toContain(businessId);
    await expectAppError(stranger.as.run(ctx => requirePermission(ctx, businessId, "contacts.view")), "NOT_FOUND");
  });

  test("a member of another business cannot reach this one", async () => {
    const { t, businessId } = await workspace();
    const otherOwner = await createUser(t, "other@example.com");
    const other = await createWorkspace(t, otherOwner);
    await expectAppError(otherOwner.as.run(ctx => requireMember(ctx, businessId)), "NOT_FOUND");
    await expect(otherOwner.as.run(ctx => requireMember(ctx, other.businessId))).resolves.toBeTruthy();
  });

  test("removed members, deleted businesses, unverified and anonymous users are refused", async () => {
    const { t, owner, businessId } = await workspace();
    const former = await createUser(t, "former@example.com");
    await addMember(t, businessId, former, "admin", "removed");
    await expectAppError(former.as.run(ctx => requireMember(ctx, businessId)), "NOT_FOUND");

    const unverified = await createUser(t, "unverified@example.com", { verified: false });
    await addMember(t, businessId, unverified, "admin");
    await expectAppError(unverified.as.run(ctx => requireMember(ctx, businessId)), "FORBIDDEN");
    await expectAppError(t.run(ctx => requireUser(ctx)), "UNAUTHENTICATED");
    await expectAppError(t.run(ctx => requireMember(ctx, businessId)), "UNAUTHENTICATED");

    await t.run(ctx => ctx.db.delete(businessId));
    await expectAppError(owner.as.run(ctx => requireMember(ctx, businessId)), "NOT_FOUND");
  });

  test("a removed row does not hide a later active membership", async () => {
    const { t, businessId } = await workspace();
    const returning = await createUser(t, "returning@example.com");
    await addMember(t, businessId, returning, "agent", "removed");
    await addMember(t, businessId, returning, "marketer");
    const { member } = await returning.as.run(ctx => requireMember(ctx, businessId));
    expect(member.role).toBe("marketer");
  });

  test("audit appends a log entry", async () => {
    const { t, owner, businessId } = await workspace();
    await t.run(ctx => audit(ctx, {
      businessId, actorType: "user", actorUserId: owner.id, action: "contacts.export", entityType: "contact",
      summary: "Exported 12 contacts.", metadata: { count: 12, skipped: undefined },
    }));
    const [entry] = await t.run(ctx => ctx.db.query("auditLog").collect());
    expect(entry).toMatchObject({ businessId, action: "contacts.export", actorUserId: owner.id, metadata: { count: 12 } });
    expect(entry.metadata).not.toHaveProperty("skipped");
  });
});

describe("permissions", () => {
  // Spec §5.2, transcribed literally: O A M Ag An.
  const table: Record<Permission, string> = {
    "contacts.view": "✓✓✓✓✓", "contacts.edit": "✓✓✓✓–", "contacts.export": "✓✓✓––", "contacts.delete": "✓✓–––",
    "campaigns.manage": "✓✓✓––", "campaigns.send": "✓✓✓––", "campaigns.approve": "✓✓–––",
    "automations.manage": "✓✓✓––", "templates.manage": "✓✓✓––", "inbox.manage": "✓✓✓✓–", "analytics.view": "✓✓✓–✓",
    "channels.manage": "✓✓–––", "integrations.manage": "✓✓–––", "settings.manage": "✓✓–––", "team.manage": "✓✓–––",
    "billing.view": "✓✓–––", "billing.manage": "✓––––",
  };

  test("can() matches the spec matrix exactly", () => {
    expect([...PERMISSIONS].sort()).toEqual(Object.keys(table).sort());
    for (const permission of PERMISSIONS) {
      ROLES.forEach((role, index) => expect(can(role, permission), `${role} ${permission}`).toBe([...table[permission]][index] === "✓"));
    }
    expect(can("owner", "unknown.permission" as Permission)).toBe(false);
  });

  test("requirePermission enforces the matrix for every role", async () => {
    const { t, businessId } = await workspace();
    const users = {} as Record<Role, Awaited<ReturnType<typeof createUser>>>;
    for (const role of ROLES) {
      users[role] = role === "owner" ? (await createUser(t, "owner2@example.com")) : await createUser(t, `${role}@example.com`);
      await addMember(t, businessId, users[role], role);
    }
    for (const role of ROLES) {
      for (const permission of PERMISSIONS) {
        const call = users[role].as.run(ctx => requirePermission(ctx, businessId, permission));
        if (can(role, permission)) await expect(call, `${role} ${permission}`).resolves.toMatchObject({ member: { role } });
        else expect((await expectAppError(call, "FORBIDDEN")).permission).toBe(permission);
      }
    }
  });
});

describe("contacts", () => {
  test("phone numbers are unique per business after normalisation", async () => {
    const { t, businessId } = await workspace();
    const first = await t.run(ctx => upsertContactByPhone(ctx, { businessId, phone: "024 123 4567", source: "manual", actor: system }));
    const again = await t.run(ctx => upsertContactByPhone(ctx, { businessId, phone: "+233241234567", source: "import", actor: system }));
    const third = await t.run(ctx => upsertContactByPhone(ctx, { businessId, phone: "233241234567", source: "inbound", actor: system }));
    expect(first.created).toBe(true);
    expect(again).toEqual({ contactId: first.contactId, created: false });
    expect(third.contactId).toBe(first.contactId);
    const contact = await t.run(ctx => ctx.db.get(first.contactId));
    expect(contact).toMatchObject({ phone: "+233241234567", phoneCountry: "GH", source: "manual", lifecycleStage: "new_lead", consent: { status: "unknown" } });
    expect((await t.run(ctx => readUsage(ctx, businessId))).contactCount).toBe(1);
    await expectAppError(t.run(ctx => upsertContactByPhone(ctx, { businessId, phone: "12345", source: "manual", actor: system })), "VALIDATION");
  });

  test("the same phone in another business is a separate contact", async () => {
    const { t, businessId } = await workspace();
    const otherOwner = await createUser(t, "other@example.com");
    const other = await createWorkspace(t, otherOwner);
    const a = await t.run(ctx => upsertContactByPhone(ctx, { businessId, phone: "0241234567", source: "manual", actor: system }));
    const b = await t.run(ctx => upsertContactByPhone(ctx, { businessId: other.businessId, phone: "0241234567", source: "manual", actor: system }));
    expect(b.created).toBe(true);
    expect(b.contactId).not.toBe(a.contactId);
  });

  test("creation emits contact.created and lead rollups; explicit consent is logged", async () => {
    const { t, owner, businessId } = await workspace();
    const { contactId } = await t.run(ctx => upsertContactByPhone(ctx, {
      businessId, phone: "0241234567", source: "qr", sourceDetail: "link_1", actor: { type: "user", userId: owner.id },
      defaults: { firstName: "Ama", lastName: "Mensah", email: "Ama@Example.com", consent: { status: "granted", source: "qr" }, customFields: { vip_level: 2 } },
    }));
    const contact = await t.run(ctx => ctx.db.get(contactId));
    expect(contact?.searchText).toBe("ama mensah +233241234567 233241234567 ama@example.com");
    const events = await t.run(ctx => ctx.db.query("events").collect());
    expect(events).toMatchObject([{ type: "contact.created", source: "qr", contactId, showInFeed: true, summary: "New contact: Ama Mensah." }]);
    const consent = await t.run(ctx => ctx.db.query("consentEvents").collect());
    expect(consent).toMatchObject([{ contactId, to: "granted", actorType: "user", actorUserId: owner.id }]);
    const day = events[0].at;
    const today = new Date(day).toISOString().slice(0, 10);
    for (const [metric, dim] of [["contacts_new", "all"], ["contacts_new", "source:qr"], ["leads_new", "all"], ["leads_new", "source:qr"]]) {
      const [row] = await t.run(ctx => readStats(ctx, { businessId, metric, dim, fromDay: today, toDay: today }));
      expect(row, `${metric} ${dim}`).toEqual({ day: today, count: 1, sum: 0 });
    }
    await expectAppError(t.run(ctx => upsertContactByPhone(ctx, {
      businessId, phone: "0201234567", source: "manual", actor: system, defaults: { customFields: { "First Name": "x" } },
    })), "VALIDATION");
  });

  test("patchContact keeps search text, enforces unique phones and audits lifecycle changes", async () => {
    const { t, businessId } = await workspace();
    const a = await t.run(ctx => upsertContactByPhone(ctx, { businessId, phone: "0241234567", source: "manual", actor: system }));
    await t.run(ctx => upsertContactByPhone(ctx, { businessId, phone: "0201234567", source: "manual", actor: system }));
    await t.run(ctx => patchContact(ctx, a.contactId, { firstName: "Kofi", lifecycleStage: "customer" }, system));
    expect(await t.run(ctx => ctx.db.get(a.contactId))).toMatchObject({ firstName: "Kofi", lifecycleStage: "customer", searchText: "kofi +233241234567 233241234567" });
    expect(await t.run(ctx => ctx.db.query("auditLog").collect())).toMatchObject([{ action: "contact.lifecycle_changed", actorType: "system" }]);
    await expectAppError(t.run(ctx => patchContact(ctx, a.contactId, { phone: "+233 20 123 4567" }, system)), "CONFLICT");
    await expectAppError(t.run(ctx => patchContact(ctx, a.contactId, { phone: "nope" }, system)), "VALIDATION");
    await t.run(ctx => patchContact(ctx, a.contactId, { phone: "0551234567" }, system));
    expect((await t.run(ctx => ctx.db.get(a.contactId)))?.phone).toBe("+233551234567");
  });

  test("setConsent writes consentEvents and audit only on change", async () => {
    const { t, businessId } = await workspace();
    const { contactId } = await t.run(ctx => upsertContactByPhone(ctx, { businessId, phone: "0241234567", source: "manual", actor: system }));
    await t.run(ctx => setConsent(ctx, { contactId, status: "service_only", source: "form", actor: system }));
    await t.run(ctx => setConsent(ctx, { contactId, status: "service_only", source: "form", actor: system }));
    expect(await t.run(ctx => ctx.db.query("consentEvents").collect())).toMatchObject([{ from: "unknown", to: "service_only", source: "form" }]);
    expect(await t.run(ctx => ctx.db.query("auditLog").collect())).toHaveLength(1);
  });

  test("opt-out suppresses, stops runs, logs and emits once; opt-in reverses it", async () => {
    const { t, owner, businessId } = await workspace();
    const { contactId } = await t.run(ctx => upsertContactByPhone(ctx, {
      businessId, phone: "0241234567", source: "manual", actor: system, defaults: { consent: { status: "granted" } },
    }));
    const runId = await t.run(async ctx => {
      const automationId = await ctx.db.insert("automations", {
        businessId, name: "Winback", category: "winback", status: "active", triggerType: "manual", triggerConfig: {},
        graph: { nodes: [], edges: [] }, version: 1, settings: { reentry: "never", respectQuietHours: true },
        createdBy: owner.id, createdAt: 0, updatedAt: 0,
      });
      return ctx.db.insert("automationRuns", {
        businessId, automationId, automationVersion: 1, contactId, status: "waiting_reply", currentNodeId: "n1",
        wakeToken: 1, context: {}, isTest: false, steps: 1, startedAt: 0, updatedAt: 0,
      });
    });
    const optOut = () => t.run(ctx => optOutContact(ctx, { contactId, channel: "whatsapp", reason: "keyword", actor: { type: "customer" } }));
    await optOut();
    await optOut();
    let contact = await t.run(ctx => ctx.db.get(contactId));
    expect(contact?.optOut.whatsapp).toBeTypeOf("number");
    expect(contact?.optOut.sms).toBeUndefined();
    expect(contact?.consent.status).toBe("granted");
    expect(await t.run(ctx => ctx.db.get(runId))).toMatchObject({ status: "stopped", endReason: "opted_out" });
    expect(await t.run(ctx => ctx.db.query("suppressions").collect())).toMatchObject([{ phone: "+233241234567", channel: "whatsapp", reason: "keyword" }]);
    expect(await t.run(ctx => ctx.db.query("events").withIndex("by_business_type_time", q => q.eq("businessId", businessId).eq("type", "contact.opted_out")).collect())).toHaveLength(1);
    expect(await t.run(ctx => ctx.db.query("consentEvents").collect())).toMatchObject([{ to: "granted" }, { to: "do_not_message", channel: "whatsapp", actorType: "customer" }]);

    await t.run(ctx => optOutContact(ctx, { contactId, channel: "all", reason: "manual", actor: { type: "user", userId: owner.id } }));
    contact = await t.run(ctx => ctx.db.get(contactId));
    expect(contact?.optOut.sms).toBeTypeOf("number");
    expect(contact?.consent.status).toBe("do_not_message");

    await t.run(ctx => optInContact(ctx, { contactId, channel: "whatsapp", source: "verbal", actor: { type: "user", userId: owner.id } }));
    contact = await t.run(ctx => ctx.db.get(contactId));
    expect(contact?.optOut.whatsapp).toBeUndefined();
    expect(contact?.optOut.sms).toBeTypeOf("number");
    expect(contact?.consent.status).toBe("granted");
    expect((await t.run(ctx => ctx.db.query("suppressions").collect())).map(row => row.channel)).toEqual(["sms"]);
  });

  test("setTags maintains links, denormalised ids and counts; rejects foreign tags and large batches", async () => {
    const { t, businessId } = await workspace();
    const a = await t.run(ctx => upsertContactByPhone(ctx, { businessId, phone: "0241234567", source: "manual", actor: system }));
    const b = await t.run(ctx => upsertContactByPhone(ctx, { businessId, phone: "0201234567", source: "manual", actor: system }));
    const [vip, lead] = await t.run(ctx => Promise.all(["VIP", "Lead"].map(name => ctx.db.insert("tags", { businessId, name, color: "orange", contactCount: 0, createdAt: 0 }))));
    await t.run(ctx => setTags(ctx, { businessId, contactIds: [a.contactId, b.contactId, a.contactId], add: [vip, lead], actor: system }));
    await t.run(ctx => setTags(ctx, { businessId, contactIds: [a.contactId], add: [vip], remove: [lead], actor: system }));
    expect((await t.run(ctx => ctx.db.get(vip)))?.contactCount).toBe(2);
    expect((await t.run(ctx => ctx.db.get(lead)))?.contactCount).toBe(1);
    expect((await t.run(ctx => ctx.db.get(a.contactId)))?.tagIds).toEqual([vip]);
    expect(await t.run(ctx => ctx.db.query("contactTags").withIndex("by_tag", q => q.eq("tagId", lead)).collect())).toMatchObject([{ contactId: b.contactId }]);

    const otherOwner = await createUser(t, "other@example.com");
    const other = await createWorkspace(t, otherOwner);
    const foreign = await t.run(ctx => ctx.db.insert("tags", { businessId: other.businessId, name: "X", color: "red", contactCount: 0, createdAt: 0 }));
    await expectAppError(t.run(ctx => setTags(ctx, { businessId, contactIds: [a.contactId], add: [foreign], actor: system })), "NOT_FOUND");
    const tooMany = Array.from({ length: 201 }, () => a.contactId as Id<"contacts">).map((id, index) => (index === 0 ? id : (`${index}` as Id<"contacts">)));
    await expectAppError(t.run(ctx => setTags(ctx, { businessId, contactIds: tooMany, add: [vip], actor: system })), "VALIDATION");
  });

  test("soft delete clears personal data and tags, keeps suppressions, and a new upsert restores the row", async () => {
    const { t, businessId } = await workspace();
    const { contactId } = await t.run(ctx => upsertContactByPhone(ctx, {
      businessId, phone: "0241234567", source: "manual", actor: system, defaults: { firstName: "Esi", email: "esi@example.com", customFields: { note: "x" } },
    }));
    const tag = await t.run(ctx => ctx.db.insert("tags", { businessId, name: "VIP", color: "orange", contactCount: 0, createdAt: 0 }));
    await t.run(ctx => setTags(ctx, { businessId, contactIds: [contactId], add: [tag], actor: system }));
    await t.run(ctx => optOutContact(ctx, { contactId, channel: "sms", reason: "manual", actor: system }));
    await t.run(ctx => softDeleteContact(ctx, contactId, system));
    const deleted = await t.run(ctx => ctx.db.get(contactId));
    expect(deleted).toMatchObject({ phone: "+233241234567", tagIds: [], customFields: {}, searchText: "+233241234567 233241234567" });
    expect(deleted?.firstName).toBeUndefined();
    expect(deleted?.email).toBeUndefined();
    expect(deleted?.deletedAt).toBeTypeOf("number");
    expect((await t.run(ctx => ctx.db.get(tag)))?.contactCount).toBe(0);
    expect(await t.run(ctx => ctx.db.query("suppressions").collect())).toHaveLength(1);
    expect((await t.run(ctx => readUsage(ctx, businessId))).contactCount).toBe(0);
    await expectAppError(t.run(ctx => patchContact(ctx, contactId, { firstName: "x" }, system)), "NOT_FOUND");

    const restored = await t.run(ctx => upsertContactByPhone(ctx, { businessId, phone: "0241234567", source: "inbound", actor: system }));
    expect(restored).toEqual({ contactId, created: true });
    expect((await t.run(ctx => ctx.db.get(contactId)))?.deletedAt).toBeUndefined();
    expect((await t.run(ctx => readUsage(ctx, businessId))).contactCount).toBe(1);
  });
});

describe("conversations", () => {
  test("one conversation per contact; inbound and outbound update the derived fields", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.parse("2026-11-25T10:00:00Z"));
    const { t, owner, businessId, whatsappChannelId } = await workspace();
    const { contactId } = await t.run(ctx => upsertContactByPhone(ctx, { businessId, phone: "0241234567", source: "manual", actor: system }));
    const conversationId = await t.run(ctx => getOrCreateConversation(ctx, { businessId, contactId, channelType: "whatsapp" }));
    expect(await t.run(ctx => getOrCreateConversation(ctx, { businessId, contactId, channelType: "sms" }))).toBe(conversationId);
    expect(await t.run(ctx => ctx.db.get(conversationId))).toMatchObject({ status: "open", assigneeUserId: null, unreadCount: 0, needsReply: false, lastChannel: "whatsapp" });

    await t.run(ctx => ctx.db.patch(conversationId, { status: "closed" }));
    const inboundId = await t.run(ctx => appendMessage(ctx, {
      businessId, conversationId, contactId, channelId: whatsappChannelId, channelType: "whatsapp", direction: "inbound",
      kind: "text", body: "  Hello,\n do you have space tomorrow?  ", status: "received", sourceType: "customer",
    }));
    const inboundAt = (await t.run(ctx => ctx.db.get(inboundId)))!.createdAt;
    expect(Math.abs(inboundAt - Date.parse("2026-11-25T10:00:00Z"))).toBeLessThan(1000);
    let conversation = await t.run(ctx => ctx.db.get(conversationId));
    expect(conversation).toMatchObject({
      status: "open", unreadCount: 1, needsReply: true, lastMessageDirection: "inbound", lastMessagePreview: "Hello, do you have space tomorrow?",
      firstInboundAt: inboundAt, lastInboundAt: inboundAt, waWindowExpiresAt: inboundAt + WHATSAPP_WINDOW_MS, slaDueAt: inboundAt + 60 * 60_000,
    });
    expect(await t.run(ctx => ctx.db.get(contactId))).toMatchObject({ lastInboundAt: inboundAt, lastInteractionAt: inboundAt });

    vi.setSystemTime(inboundAt + 5 * 60_000);
    await t.run(ctx => appendMessage(ctx, {
      businessId, conversationId, contactId, channelId: whatsappChannelId, channelType: "whatsapp", direction: "outbound",
      kind: "text", body: "Yes, 10am works.", status: "queued", sourceType: "agent", sentByUserId: owner.id, purpose: "service",
    }));
    conversation = await t.run(ctx => ctx.db.get(conversationId));
    expect(conversation).toMatchObject({ status: "waiting_on_customer", needsReply: false, unreadCount: 1, lastMessageDirection: "outbound", firstInboundAt: inboundAt });
    expect(conversation?.slaDueAt).toBeUndefined();

    await t.run(ctx => appendMessage(ctx, {
      businessId, conversationId, contactId, direction: "internal", kind: "note", body: "Prefers mornings", status: "note", sourceType: "agent", sentByUserId: owner.id,
    }));
    conversation = await t.run(ctx => ctx.db.get(conversationId));
    expect(conversation).toMatchObject({ lastMessageDirection: "internal", lastChannel: "whatsapp", status: "waiting_on_customer", needsReply: false });
    expect(await t.run(ctx => ctx.db.query("messages").withIndex("by_conversation", q => q.eq("conversationId", conversationId)).collect())).toHaveLength(3);
  });

  test("SLA follows settings; SMS inbound does not open a WhatsApp window; foreign ids are rejected", async () => {
    const { t, businessId, smsChannelId } = await workspace();
    await t.run(async ctx => {
      const settings = await ctx.db.query("businessSettings").first();
      await ctx.db.patch(settings!._id, { messaging: { ...settings!.messaging, followUpSlaMinutes: 15 } });
    });
    const { contactId } = await t.run(ctx => upsertContactByPhone(ctx, { businessId, phone: "0241234567", source: "manual", actor: system }));
    const conversationId = await t.run(ctx => getOrCreateConversation(ctx, { businessId, contactId, channelType: "sms" }));
    const before = Date.now();
    await t.run(ctx => appendMessage(ctx, {
      businessId, conversationId, contactId, channelId: smsChannelId, channelType: "sms", direction: "inbound", kind: "text", body: "Hi", status: "received", sourceType: "customer",
    }));
    const conversation = await t.run(ctx => ctx.db.get(conversationId));
    expect(conversation?.waWindowExpiresAt).toBeUndefined();
    expect(conversation!.slaDueAt! - before).toBeGreaterThanOrEqual(15 * 60_000);
    expect(conversation!.slaDueAt! - before).toBeLessThan(16 * 60_000);

    const otherOwner = await createUser(t, "other@example.com");
    const other = await createWorkspace(t, otherOwner);
    await expectAppError(t.run(ctx => getOrCreateConversation(ctx, { businessId: other.businessId, contactId, channelType: "sms" })), "NOT_FOUND");
    await expectAppError(t.run(ctx => appendMessage(ctx, {
      businessId: other.businessId, conversationId, contactId, channelType: "sms", direction: "inbound", kind: "text", body: "x", status: "received", sourceType: "customer",
    })), "NOT_FOUND");
  });

  test("campaign outbound stamps the contact's last campaign without counting as an interaction", async () => {
    const { t, owner, businessId, smsChannelId } = await workspace();
    const { contactId } = await t.run(ctx => upsertContactByPhone(ctx, { businessId, phone: "0241234567", source: "manual", actor: system }));
    const campaignId = await insertCampaign(t, businessId, owner.id);
    const conversationId = await t.run(ctx => getOrCreateConversation(ctx, { businessId, contactId, channelType: "sms" }));
    await t.run(ctx => appendMessage(ctx, {
      businessId, conversationId, contactId, channelId: smsChannelId, channelType: "sms", direction: "outbound", kind: "text",
      body: "20% off today", status: "queued", sourceType: "campaign", campaignId, purpose: "marketing",
    }));
    const contact = await t.run(ctx => ctx.db.get(contactId));
    expect(contact?.lastCampaignId).toBe(campaignId);
    expect(contact?.lastInteractionAt).toBeUndefined();
    expect((await t.run(ctx => ctx.db.get(conversationId)))?.status).toBe("open");
  });
});

describe("events and rollups", () => {
  test("rollupsFor follows the spec table", () => {
    const businessId = "b" as Id<"businesses">;
    const campaignId = "c1" as Id<"campaigns">;
    expect(rollupsFor({ businessId, type: "message.sent", summary: "", channel: "sms", campaignId, value: 12 })).toEqual([
      { metric: "messages_sent", dims: ["channel:sms", "campaign:c1"], count: 1, sum: 0 },
      { metric: "cost", dims: ["channel:sms", "campaign:c1"], count: 1, sum: 12 },
    ]);
    expect(rollupsFor({ businessId, type: "message.failed", summary: "", channel: "whatsapp", metadata: { reason: "opted_out" } })).toEqual([
      { metric: "messages_failed", dims: ["channel:whatsapp", "reason:opted_out"], count: 1, sum: 0 },
    ]);
    expect(rollupsFor({ businessId, type: "message.inbound", summary: "", channel: "sms" }).map(r => r.metric)).toEqual(["messages_inbound"]);
    expect(rollupsFor({ businessId, type: "message.inbound", summary: "", channel: "sms", campaignId, metadata: { isReply: true, segmentId: "s1" } })[1])
      .toEqual({ metric: "replies", dims: ["channel:sms", "campaign:c1", "segment:s1"], count: 1, sum: 0 });
    expect(rollupsFor({ businessId, type: "contact.created", summary: "", source: "import", metadata: { lifecycleStage: "customer" } }).map(r => r.metric)).toEqual(["contacts_new"]);
    expect(rollupsFor({ businessId, type: "campaign.launched", summary: "", metadata: { strategy: "whatsapp_then_sms", goal: "winback" } }))
      .toEqual([{ metric: "campaigns_sent", dims: ["channel:whatsapp_then_sms", "goal:winback"], count: 1, sum: 0 }]);
    expect(rollupsFor({ businessId, type: "campaign.completed", summary: "" })).toEqual([]);
    expect(rollupsFor({ businessId, type: "conversation.closed", summary: "", value: 5000, metadata: { assigneeUserId: "u1" } })).toEqual([
      { metric: "conversations_closed", dims: ["assignee:u1"], count: 1, sum: 0 },
      { metric: "resolution", dims: ["assignee:u1"], count: 1, sum: 5000 },
    ]);
    expect(rollupsFor({ businessId, type: "capture.scanned", summary: "", captureLinkId: "l1" as Id<"captureLinks">, metadata: { kind: "qr" } }))
      .toEqual([{ metric: "capture_scans", dims: ["link:l1", "kind:qr"], count: 1, sum: 0 }]);
    expect(rollupsFor({ businessId, type: "member.invited", summary: "" })).toEqual([]);
  });

  test("recordEvent rolls up by business-time-zone day across shards and readStats sums them", async () => {
    const { t, owner, businessId } = await workspace();
    await t.run(ctx => ctx.db.patch(businessId, { timezone: "Asia/Tokyo" }));
    const campaignId = await insertCampaign(t, businessId, owner.id);
    let call = 0;
    vi.spyOn(Math, "random").mockImplementation(() => (call++ % NUM_SHARDS) / NUM_SHARDS);
    const contactId = (await t.run(ctx => upsertContactByPhone(ctx, { businessId, phone: "0241234567", source: "manual", actor: system }))).contactId;
    // 2026-11-24T16:00Z is 2026-11-25 01:00 in Tokyo.
    const at = Date.parse("2026-11-24T16:00:00Z");
    for (let index = 0; index < 6; index++) {
      await t.run(ctx => recordEvent(ctx, {
        businessId, type: "conversion.recorded", at: at + index, summary: "Booked", contactId, campaignId, source: "qr", value: 1000,
        metadata: { conversionType: "booking", reactivation: index % 2 === 0, assigneeUserId: "u1", goal: "winback" },
      }));
    }
    await t.run(ctx => recordEvent(ctx, { businessId, type: "conversion.recorded", at: Date.parse("2026-11-26T03:00:00Z"), summary: "Sale", contactId, value: 500, source: "manual" }));

    const conversions = await t.run(ctx => readStats(ctx, { businessId, metric: "conversions", dim: "all", fromDay: "2026-11-24", toDay: "2026-11-26" }));
    expect(conversions).toEqual([{ day: "2026-11-24", count: 0, sum: 0 }, { day: "2026-11-25", count: 6, sum: 0 }, { day: "2026-11-26", count: 1, sum: 0 }]);
    const revenue = await t.run(ctx => readStats(ctx, { businessId, metric: "revenue", dim: `campaign:${campaignId}`, fromDay: "2026-11-25", toDay: "2026-11-26" }));
    expect(revenue).toEqual([{ day: "2026-11-25", count: 6, sum: 6000 }, { day: "2026-11-26", count: 0, sum: 0 }]);
    const reactivated = await t.run(ctx => readStats(ctx, { businessId, metric: "reactivated", dim: "all", fromDay: "2026-11-25", toDay: "2026-11-25" }));
    expect(reactivated[0].count).toBe(3);
    for (const dim of ["source:qr", "assignee:u1", "type:booking", "goal:winback"]) {
      const [row] = await t.run(ctx => readStats(ctx, { businessId, metric: "conversions", dim, fromDay: "2026-11-25", toDay: "2026-11-25" }));
      expect(row.count, dim).toBe(6);
    }
    const shards = await t.run(ctx => ctx.db.query("statsDaily").withIndex("by_key", q => q.eq("businessId", businessId).eq("metric", "conversions").eq("dim", "all").eq("day", "2026-11-25")).collect());
    expect(shards.length).toBeGreaterThan(1);
    expect(shards.length).toBeLessThanOrEqual(NUM_SHARDS);
    const feed = await t.run(ctx => ctx.db.query("events").withIndex("by_business_type_time", q => q.eq("businessId", businessId).eq("type", "conversion.recorded")).collect());
    expect(feed).toHaveLength(7);
    expect(feed[0].showInFeed).toBe(false);
  });

  test("rollups never mix businesses; bumpStat always writes `all`", async () => {
    const { t, businessId } = await workspace();
    const otherOwner = await createUser(t, "other@example.com");
    const other = await createWorkspace(t, otherOwner);
    await t.run(ctx => bumpStat(ctx, { businessId, metric: "replies", dims: ["channel:sms", "all"], day: "2026-11-25", count: 2 }));
    await t.run(ctx => bumpStat(ctx, { businessId: other.businessId, metric: "replies", dims: [], day: "2026-11-25" }));
    const read = (id: Id<"businesses">, dim: string) => t.run(ctx => readStats(ctx, { businessId: id, metric: "replies", dim, fromDay: "2026-11-25", toDay: "2026-11-25" }));
    expect((await read(businessId, "all"))[0].count).toBe(2);
    expect((await read(businessId, "channel:sms"))[0].count).toBe(2);
    expect((await read(other.businessId, "all"))[0].count).toBe(1);
    expect(await t.run(ctx => readStats(ctx, { businessId, metric: "replies", dim: "all", fromDay: "2026-11-26", toDay: "2026-11-25" }))).toEqual([]);
  });

  test("entity stats are sharded and summed on read", async () => {
    const { t, businessId } = await workspace();
    let call = 0;
    vi.spyOn(Math, "random").mockImplementation(() => (call++ % NUM_SHARDS) / NUM_SHARDS);
    for (let index = 0; index < 10; index++) {
      await t.run(ctx => bumpEntityStat(ctx, { businessId, entityType: "campaign", entityId: "c1", counts: { sent: 1, delivered: index % 2 } }));
    }
    await t.run(ctx => bumpEntityStat(ctx, { businessId, entityType: "campaign", entityId: "c2", counts: { sent: 5 } }));
    expect(await t.run(ctx => readEntityStats(ctx, "campaign", "c1"))).toEqual({ sent: 10, delivered: 5 });
    expect(await t.run(ctx => readEntityStats(ctx, "campaign", "missing"))).toEqual({});
    expect(await t.run(ctx => ctx.db.query("entityStatShards").withIndex("by_entity", q => q.eq("entityType", "campaign").eq("entityId", "c1")).collect())).toHaveLength(NUM_SHARDS);
  });
});

describe("usage", () => {
  test("credits: grant, reserve, settle a campaign, direct sends; ledger sums to available", async () => {
    const { t, owner, businessId } = await workspace();
    const campaignId = await insertCampaign(t, businessId, owner.id);
    const second = await insertCampaign(t, businessId, owner.id);
    await t.run(ctx => grantSmsCredits(ctx, { businessId, amount: 100, reason: "purchase", paymentRef: "pay_1" }));
    await t.run(ctx => reserveSmsCredits(ctx, { businessId, amount: 60, campaignId }));
    await expectAppError(t.run(ctx => reserveSmsCredits(ctx, { businessId, amount: 41 })), "INSUFFICIENT_CREDITS");
    await expectAppError(t.run(ctx => debitSmsCredits(ctx, { businessId, amount: 41 })), "INSUFFICIENT_CREDITS");
    await t.run(ctx => debitSmsCredits(ctx, { businessId, amount: 5 }));
    // The campaign used 20 of its 60: one write charges 20 and releases 40.
    expect(await t.run(ctx => settleReservation(ctx, { businessId, campaignId, reserved: 60, used: 20 }))).toBe(40);
    expect(await t.run(ctx => releaseSmsCredits(ctx, { businessId, amount: 1 }))).toBe(0);
    let usage = await t.run(ctx => readUsage(ctx, businessId));
    expect(usage).toMatchObject({ smsCreditBalance: 75, smsCreditsReserved: 0 });
    // Using more than reserved records the overdraft as a send.
    await t.run(ctx => reserveSmsCredits(ctx, { businessId, amount: 10, campaignId: second }));
    expect(await t.run(ctx => settleReservation(ctx, { businessId, campaignId: second, reserved: 10, used: 12 }))).toBe(0);
    usage = await t.run(ctx => readUsage(ctx, businessId));
    expect(usage).toMatchObject({ smsCreditBalance: 63, smsCreditsReserved: 0 });
    const ledger = await t.run(ctx => ctx.db.query("smsCreditLedger").withIndex("by_business", q => q.eq("businessId", businessId)).collect());
    expect(ledger.map(row => [row.reason, row.delta])).toEqual([["purchase", 100], ["reserve", -60], ["send", -5], ["release", 40], ["reserve", -10], ["send", -2]]);
    expect(ledger.reduce((sum, row) => sum + row.delta, 0)).toBe(usage.smsCreditBalance - usage.smsCreditsReserved);
    await expectAppError(t.run(ctx => grantSmsCredits(ctx, { businessId, amount: 1.5 })), "VALIDATION");
  });

  test("the usage row is created lazily and rolls over each month in the business time zone", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.parse("2026-11-30T12:00:00Z"));
    const { t, businessId } = await workspace();
    await t.run(async ctx => {
      const row = await ctx.db.query("businessUsage").first();
      await ctx.db.delete(row!._id);
    });
    expect(await t.run(ctx => readUsage(ctx, businessId))).toMatchObject({ period: "2026-11", contactCount: 0 });
    await t.run(async ctx => {
      const usage = await getUsage(ctx, businessId);
      await ctx.db.patch(usage._id, { periodSmsSegments: 7, contactCount: 3 });
    });
    vi.setSystemTime(Date.parse("2026-12-01T00:30:00Z"));
    expect(await t.run(ctx => readUsage(ctx, businessId))).toMatchObject({ period: "2026-12", periodSmsSegments: 0, contactCount: 3 });
    const usage = await t.run(ctx => getUsage(ctx, businessId));
    expect(usage).toMatchObject({ period: "2026-12", periodSmsSegments: 0, contactCount: 3 });
    expect(await t.run(ctx => ctx.db.query("businessUsage").collect())).toHaveLength(1);
  });
});
