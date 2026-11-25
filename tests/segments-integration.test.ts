import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import { upsertContactByPhone, type ContactInput } from "../convex/core/contacts";
import type { Actor } from "../convex/core/tenancy";
import { DAY } from "../convex/lib/time";
import { evaluateContact, iterateSegment, seedSystemSegments } from "../convex/segments/lib";
import {
  CUSTOM_OPERATORS, DATE_FIELDS, describeRules, evaluateRule, FIELD_OPERATORS, matchesRules, validateRules,
  type EvalContext, type Facts, type Rule, type Rules,
} from "../convex/segments/rules";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex, type TestConvex } from "./helpers/workspace";

const NOW = Date.parse("2026-11-25T12:00:00Z");
const ctx: EvalContext = { now: NOW, timeZone: "Africa/Accra", marketingRequiresExplicitConsent: true };
const base = {
  _id: "c1", _creationTime: 0, businessId: "b1", phone: "+233241234567", searchText: "", whatsapp: "yes", sms: "unknown",
  tagIds: ["t1"], lifecycleStage: "customer", leadTemperature: "hot", ownerUserId: "u1", branchId: "br1", source: "qr",
  consent: { status: "granted" }, optOut: {}, preferredService: "Braids", birthday: "11-30",
  lastVisitAt: NOW - 90 * DAY, lastInteractionAt: NOW - 5 * DAY, createdAt: NOW - 400 * DAY,
  customFields: { vip_level: 3, note: "Prefers mornings", member: true, renewal: "2026-12-01", empty: null },
  isSample: false, updatedAt: NOW,
} as unknown as Doc<"contacts">;
const facts: Facts = { campaignReplies: { camp1: ["Yes please, book me"], camp2: null }, conversionTimes: [NOW - 10 * DAY] };
const noFacts: Facts = { campaignReplies: {}, conversionTimes: [] };
const variant = (patch: Record<string, unknown>) => ({ ...base, ...patch }) as Doc<"contacts">;
/** Evaluated with no conversions and no campaign replies. */
const NEVER_CONVERTED = variant({});

const NINETY_DAYS_AGO = NOW - 90 * DAY; // 2026-08-27 12:00Z
const DATE_CASES: Array<[Rule, Doc<"contacts">, boolean]> = DATE_FIELDS.flatMap(field => {
  const set = variant({ [field]: NINETY_DAYS_AGO });
  const unset = variant({ [field]: undefined });
  return [
    [{ field, op: "more_than_days_ago", value: 60 }, set, true], [{ field, op: "more_than_days_ago", value: 120 }, set, false],
    [{ field, op: "less_than_days_ago", value: 100 }, set, true], [{ field, op: "less_than_days_ago", value: 30 }, set, false],
    [{ field, op: "before", value: "2026-09-01" }, set, true], [{ field, op: "before", value: "2026-08-27" }, set, false],
    [{ field, op: "after", value: "2026-08-26" }, set, true], [{ field, op: "after", value: "2026-09-01" }, set, false],
    [{ field, op: "is_set" }, set, true], [{ field, op: "is_set" }, unset, false],
    [{ field, op: "is_not_set" }, unset, true], [{ field, op: "is_not_set" }, set, false],
  ] as Array<[Rule, Doc<"contacts">, boolean]>;
});

// [rule, contact, expected]: every field/operator pair, with a matching and a non-matching case.
const CASES: Array<[Rule, Doc<"contacts">, boolean]> = [
  ...DATE_CASES,
  // Date fields.
  [{ field: "lastVisitAt", op: "more_than_days_ago", value: 60 }, base, true],
  [{ field: "lastVisitAt", op: "more_than_days_ago", value: 120 }, base, false],
  [{ field: "lastVisitAt", op: "more_than_days_ago", value: 60 }, variant({ lastVisitAt: undefined }), false],
  [{ field: "lastInteractionAt", op: "less_than_days_ago", value: 7 }, base, true],
  [{ field: "lastInteractionAt", op: "less_than_days_ago", value: 3 }, base, false],
  [{ field: "createdAt", op: "before", value: "2025-11-01" }, base, true],
  [{ field: "createdAt", op: "before", value: "2025-10-01" }, base, false],
  [{ field: "lastVisitAt", op: "after", value: "2026-08-27" }, base, false],
  [{ field: "lastVisitAt", op: "after", value: "2026-08-26" }, base, true],
  [{ field: "lastVisitAt", op: "after", value: NOW - 100 * DAY }, base, true],
  [{ field: "lastInboundAt", op: "is_set" }, base, false],
  [{ field: "lastInboundAt", op: "is_set" }, variant({ lastInboundAt: NOW }), true],
  [{ field: "lastCampaignAt", op: "is_not_set" }, base, true],
  [{ field: "lastCampaignAt", op: "is_not_set" }, variant({ lastCampaignAt: NOW }), false],
  // Tags, enums.
  [{ field: "tag", op: "has", value: "t1" }, base, true],
  [{ field: "tag", op: "has", value: "t2" }, base, false],
  [{ field: "tag", op: "has_not", value: "t2" }, base, true],
  [{ field: "tag", op: "has_not", value: "t1" }, base, false],
  [{ field: "source", op: "is", value: "qr" }, base, true],
  [{ field: "source", op: "is", value: ["import", "manual"] }, base, false],
  [{ field: "source", op: "is_not", value: "import" }, base, true],
  [{ field: "source", op: "is_not", value: "qr" }, base, false],
  [{ field: "lifecycleStage", op: "is", value: ["customer", "vip"] }, base, true],
  [{ field: "lifecycleStage", op: "is_not", value: "customer" }, base, false],
  [{ field: "leadTemperature", op: "is", value: "hot" }, base, true],
  [{ field: "leadTemperature", op: "is", value: "hot" }, variant({ leadTemperature: undefined }), false],
  [{ field: "leadTemperature", op: "is_not", value: "cold" }, base, true],
  [{ field: "leadTemperature", op: "is_not", value: "hot" }, base, false],
  // Consent and channels.
  [{ field: "consent", op: "allows_marketing" }, base, true],
  [{ field: "consent", op: "allows_marketing" }, variant({ consent: { status: "service_only" } }), false],
  [{ field: "consent", op: "is", value: "granted" }, base, true],
  [{ field: "consent", op: "is", value: "unknown" }, base, false],
  [{ field: "channel", op: "has_whatsapp" }, base, true],
  [{ field: "channel", op: "has_whatsapp" }, variant({ whatsapp: "unknown" }), false],
  [{ field: "channel", op: "sms_only" }, variant({ whatsapp: "no" }), true],
  [{ field: "channel", op: "sms_only" }, base, false],
  [{ field: "channel", op: "has_sms" }, base, true],
  [{ field: "channel", op: "has_sms" }, variant({ sms: "no" }), false],
  // Preferred service.
  [{ field: "preferredService", op: "is", value: "braids" }, base, true],
  [{ field: "preferredService", op: "is", value: "nails" }, base, false],
  [{ field: "preferredService", op: "contains", value: "aid" }, base, true],
  [{ field: "preferredService", op: "contains", value: "x" }, variant({ preferredService: undefined }), false],
  [{ field: "preferredService", op: "is_set" }, base, true],
  [{ field: "preferredService", op: "is_set" }, variant({ preferredService: "  " }), false],
  // Birthday (today is 2026-11-25 in Accra).
  [{ field: "birthday", op: "this_month" }, base, true],
  [{ field: "birthday", op: "this_month" }, variant({ birthday: "12-01" }), false],
  [{ field: "birthday", op: "in_next_days", value: 5 }, base, true],
  [{ field: "birthday", op: "in_next_days", value: 4 }, base, false],
  [{ field: "birthday", op: "in_next_days", value: 40 }, variant({ birthday: "01-03" }), true],
  // Campaign replies and conversions (facts loaded by segments/lib).
  [{ field: "campaignReply", op: "replied", value: "camp1" }, base, true],
  [{ field: "campaignReply", op: "replied", value: "camp2" }, base, false],
  [{ field: "campaignReply", op: "not_replied", value: "camp2" }, base, true],
  [{ field: "campaignReply", op: "not_replied", value: "camp1" }, base, false],
  [{ field: "campaignReply", op: "reply_contains", value: { campaignId: "camp1", text: "BOOK" } }, base, true],
  [{ field: "campaignReply", op: "reply_contains", value: { campaignId: "camp1", text: "price" } }, base, false],
  [{ field: "conversion", op: "has_converted" }, base, true],
  [{ field: "conversion", op: "not_converted" }, base, false],
  [{ field: "conversion", op: "converted_in_last_days", value: 30 }, base, true],
  [{ field: "conversion", op: "converted_in_last_days", value: 7 }, base, false],
  // Owner and branch.
  [{ field: "owner", op: "is", value: "u1" }, base, true],
  [{ field: "owner", op: "is", value: "u2" }, base, false],
  [{ field: "owner", op: "is_not", value: "u2" }, base, true],
  [{ field: "owner", op: "is_not", value: "u1" }, base, false],
  [{ field: "branch", op: "is", value: "br1" }, base, true],
  [{ field: "branch", op: "is_not", value: "br1" }, base, false],
  // Custom fields by type.
  [{ field: "custom.note", op: "is", value: "PREFERS MORNINGS" }, base, true],
  [{ field: "custom.vip_level", op: "is", value: 2 }, base, false],
  [{ field: "custom.vip_level", op: "is_not", value: 2 }, base, true],
  [{ field: "custom.missing", op: "is_not", value: "x" }, base, true],
  [{ field: "custom.note", op: "contains", value: "morning" }, base, true],
  [{ field: "custom.note", op: "contains", value: "evening" }, base, false],
  [{ field: "custom.note", op: "is_set" }, base, true],
  [{ field: "custom.empty", op: "is_set" }, base, false],
  [{ field: "custom.empty", op: "is_not_set" }, base, true],
  [{ field: "custom.note", op: "is_not_set" }, base, false],
  [{ field: "custom.vip_level", op: "gt", value: 2 }, base, true],
  [{ field: "custom.vip_level", op: "gt", value: 3 }, base, false],
  [{ field: "custom.vip_level", op: "gte", value: 3 }, base, true],
  [{ field: "custom.vip_level", op: "lt", value: 3 }, base, false],
  [{ field: "custom.vip_level", op: "lte", value: 3 }, base, true],
  [{ field: "custom.note", op: "gt", value: 1 }, base, false],
  [{ field: "custom.renewal", op: "before", value: "2026-12-02" }, base, true],
  [{ field: "custom.renewal", op: "after", value: "2026-12-01" }, base, false],
  [{ field: "custom.renewal", op: "after", value: "2026-11-30" }, base, true],
  [{ field: "custom.member", op: "is_true" }, base, true],
  [{ field: "custom.member", op: "is_false" }, base, false],
  // Counterparts so every pair has a match and a non-match.
  [{ field: "lifecycleStage", op: "is", value: "lead" }, base, false],
  [{ field: "lifecycleStage", op: "is_not", value: "lead" }, base, true],
  [{ field: "branch", op: "is", value: "br2" }, base, false],
  [{ field: "branch", op: "is_not", value: "br2" }, base, true],
  [{ field: "custom.vip_level", op: "is_not", value: 3 }, base, false],
  [{ field: "custom.vip_level", op: "gte", value: 4 }, base, false],
  [{ field: "custom.vip_level", op: "lt", value: 4 }, base, true],
  [{ field: "custom.vip_level", op: "lte", value: 2 }, base, false],
  [{ field: "custom.renewal", op: "before", value: "2026-12-01" }, base, false],
  [{ field: "custom.member", op: "is_true" }, variant({ customFields: { member: false } }), false],
  [{ field: "custom.member", op: "is_false" }, variant({ customFields: { member: false } }), true],
  [{ field: "conversion", op: "has_converted" }, NEVER_CONVERTED, false],
  [{ field: "conversion", op: "not_converted" }, NEVER_CONVERTED, true],
];

describe("rule evaluation (pure)", () => {
  test.each(CASES.map(([rule, contact, expected], index) => [index, `${rule.field} ${rule.op}`, rule, contact, expected] as const))(
    "#%i %s", (_index, _label, rule, contact, expected) => {
      expect(evaluateRule(contact, rule, ctx, contact === NEVER_CONVERTED ? noFacts : facts)).toBe(expected);
    });

  test("every field/operator pair in the spec table is covered, each with a match and a non-match", () => {
    const covered = new Map<string, Set<boolean>>();
    for (const [rule, , expected] of CASES) {
      const field = rule.field.startsWith("custom.") ? "custom" : rule.field;
      const key = `${field}:${rule.op}`;
      covered.set(key, (covered.get(key) ?? new Set()).add(expected));
    }
    const expectedPairs = [
      ...Object.entries(FIELD_OPERATORS).flatMap(([field, ops]) => ops.map(op => `${field}:${op}`)),
      ...CUSTOM_OPERATORS.map(op => `custom:${op}`),
    ];
    const missing = expectedPairs.filter(pair => !covered.has(pair));
    expect(missing).toEqual([]);
    const oneSided = [...covered.entries()].filter(([, outcomes]) => outcomes.size < 2).map(([pair]) => pair);
    expect(oneSided).toEqual([]);
  });

  test("include match all/any, exclusions, deleted contacts and empty rules", () => {
    const vip: Rule = { field: "tag", op: "has", value: "t1" };
    const cold: Rule = { field: "leadTemperature", op: "is", value: "cold" };
    const rules = (match: "all" | "any", include: Rule[], exclude: Rule[] = []): Rules => ({ match, include, exclude });
    expect(matchesRules(base, rules("all", [vip, cold]), ctx)).toBe(false);
    expect(matchesRules(base, rules("any", [vip, cold]), ctx)).toBe(true);
    expect(matchesRules(base, rules("all", []), ctx)).toBe(true);
    expect(matchesRules(base, rules("all", [vip], [cold]), ctx)).toBe(true);
    expect(matchesRules(base, rules("all", [vip], [cold, { field: "source", op: "is", value: "qr" }]), ctx)).toBe(false);
    expect(matchesRules(variant({ deletedAt: NOW }), rules("all", []), ctx)).toBe(false);
    expect(evaluateRule(base, { field: "unknown", op: "is", value: 1 }, ctx)).toBe(false);
  });

  test("leap-day birthdays match 28 February in other years; explicit-consent setting changes allows_marketing", () => {
    const leap = variant({ birthday: "02-29" });
    const feb27 = { ...ctx, now: Date.parse("2027-02-27T12:00:00Z") };
    expect(evaluateRule(leap, { field: "birthday", op: "in_next_days", value: 1 }, feb27)).toBe(true);
    expect(evaluateRule(leap, { field: "birthday", op: "in_next_days", value: 0 }, feb27)).toBe(false);
    const serviceOnly = variant({ consent: { status: "service_only" } });
    expect(evaluateRule(serviceOnly, { field: "consent", op: "allows_marketing" }, { ...ctx, marketingRequiresExplicitConsent: false })).toBe(true);
  });

  test("validateRules reports bad fields, operators and values; describeRules reads naturally", () => {
    const ok: Rules = { match: "all", include: CASES.map(([rule]) => rule).slice(0, 20), exclude: [] };
    expect(validateRules(ok)).toEqual([]);
    expect(validateRules({ match: "all", include: CASES.map(([rule]) => rule), exclude: [] })).toEqual(expect.arrayContaining([expect.stringMatching(/at most 20/)]));
    const bad = (rule: Rule) => validateRules({ match: "all", include: [rule], exclude: [] });
    expect(bad({ field: "phone", op: "is", value: "x" })[0]).toMatch(/not a field/);
    expect(bad({ field: "tag", op: "is", value: "t1" })[0]).toMatch(/can't be used/);
    expect(bad({ field: "lastVisitAt", op: "more_than_days_ago", value: -1 })[0]).toMatch(/days/);
    expect(bad({ field: "lastVisitAt", op: "before", value: "2026-02-30" })[0]).toMatch(/date/);
    expect(bad({ field: "source", op: "is", value: "carrier pigeon" })[0]).toMatch(/valid option/);
    expect(bad({ field: "custom.First Name", op: "is", value: "x" })[0]).toMatch(/not a field/);
    expect(bad({ field: "custom.vip", op: "gt", value: "3" })[0]).toMatch(/number/);
    expect(bad({ field: "campaignReply", op: "reply_contains", value: { campaignId: "c" } })[0]).toMatch(/campaign and the words/);
    expect(describeRules({
      match: "all", include: [{ field: "lastVisitAt", op: "more_than_days_ago", value: 60 }, { field: "tag", op: "has", value: "t1" }],
      exclude: [{ field: "consent", op: "is", value: "do_not_message" }],
    }, { tags: { t1: "VIP" } })).toBe('Contacts where last visit was more than 60 days ago and tagged "VIP", excluding those where consent is do not message.');
    expect(describeRules({ match: "any", include: [], exclude: [] })).toBe("All contacts.");
  });
});

const system: Actor = { type: "system" };

async function setup() {
  const t = setupConvex();
  const owner = await createUser(t, "owner@example.com");
  const ws = await createWorkspace(t, owner);
  return { t, owner, ...ws };
}

async function seedContacts(t: TestConvex, businessId: Id<"businesses">, rows: Array<Partial<ContactInput>>) {
  const ids: Id<"contacts">[] = [];
  for (const [index, defaults] of rows.entries()) {
    const phone = `+2332412${String(10000 + index).padStart(5, "0")}`;
    ids.push((await t.run(ctx => upsertContactByPhone(ctx, { businessId, phone, source: "manual", actor: system, defaults }))).contactId);
  }
  return ids;
}

describe("segments with data", () => {
  beforeEach(() => vi.useFakeTimers({ now: NOW }));
  afterEach(() => vi.useRealTimers());

  test("campaignReply and conversion rules use indexed facts", async () => {
    const { t, owner, businessId, smsChannelId } = await setup();
    const [replied, silent] = await seedContacts(t, businessId, [{ firstName: "Ama" }, { firstName: "Kofi" }]);
    const campaignId = await t.run(ctx => ctx.db.insert("campaigns", {
      businessId, name: "Promo", goal: "promo", status: "completed", builderStep: 6, audience: { type: "contacts" }, channelStrategy: "sms_only",
      fallbackAfterMinutes: 0, message: { body: "Hi", variableDefaults: {} }, confirmations: { consent: true, smsOptOut: true },
      creditsReserved: 0, createdBy: owner.id, createdAt: 0, updatedAt: 0,
    }));
    await t.run(async ctx => {
      for (const contactId of [replied, silent]) {
        await ctx.db.insert("campaignRecipients", { businessId, campaignId, contactId, phone: "+233", status: "delivered", updatedAt: 0, repliedAt: contactId === replied ? NOW : undefined });
      }
      const conversationId = await ctx.db.insert("conversations", {
        businessId, contactId: replied, status: "open", assigneeUserId: null, lastMessageAt: NOW, lastMessagePreview: "x", lastMessageDirection: "inbound",
        lastChannel: "sms", unreadCount: 1, needsReply: true, createdAt: 0,
      });
      await ctx.db.insert("messages", {
        businessId, conversationId, contactId: replied, channelId: smsChannelId, channelType: "sms", direction: "inbound", kind: "text",
        body: "Can I book for Saturday?", status: "received", attempts: 0, sourceType: "customer", createdAt: NOW,
      });
      await ctx.db.insert("conversions", { businessId, contactId: replied, type: "booking", reactivation: false, markedBy: owner.id, assigneeUserId: null, at: NOW - DAY });
    });
    const evaluate = (contactId: Id<"contacts">, rule: Rule) => t.run(async ctx => evaluateContact(ctx, (await ctx.db.get(contactId))!, { match: "all", include: [rule], exclude: [] }));
    expect(await evaluate(replied, { field: "campaignReply", op: "replied", value: campaignId })).toBe(true);
    expect(await evaluate(silent, { field: "campaignReply", op: "replied", value: campaignId })).toBe(false);
    expect(await evaluate(silent, { field: "campaignReply", op: "not_replied", value: campaignId })).toBe(true);
    expect(await evaluate(replied, { field: "campaignReply", op: "reply_contains", value: { campaignId, text: "saturday" } })).toBe(true);
    expect(await evaluate(replied, { field: "campaignReply", op: "replied", value: "not-an-id" })).toBe(false);
    expect(await evaluate(replied, { field: "conversion", op: "converted_in_last_days", value: 7 })).toBe(true);
    expect(await evaluate(silent, { field: "conversion", op: "not_converted" })).toBe(true);
  });

  test("a dynamic segment's recount matches the preview; edits trigger a new count", async () => {
    const { t, owner, businessId } = await setup();
    await seedContacts(t, businessId, [
      { lastInteractionAt: NOW - 90 * DAY, consent: { status: "granted" }, whatsapp: "yes" },
      { lastInteractionAt: NOW - 70 * DAY, consent: { status: "unknown" }, whatsapp: "no", sms: "yes" },
      { lastInteractionAt: NOW - 10 * DAY, consent: { status: "granted" } },
      { lastInteractionAt: NOW - 200 * DAY, consent: { status: "do_not_message" } },
    ]);
    const rules: Rules = { match: "all", include: [{ field: "lastInteractionAt", op: "more_than_days_ago", value: 60 }], exclude: [] };
    const preview = await owner.as.query(api.segments.queries.preview, { businessId, rules });
    expect(preview).toMatchObject({ scanned: 4, matched: 3, estimatedCount: 3, exact: true, channel: { whatsapp: 1, smsOnly: 1 } });
    expect(preview.sample).toHaveLength(3);
    expect(preview.warnings).toEqual([
      "1 contact cannot receive marketing because consent is missing.",
      "1 contact only has SMS, not WhatsApp.",
      "This segment includes opted-out contacts. They will be excluded automatically.",
    ]);
    expect(preview.summary).toBe("Contacts where last interaction was more than 60 days ago.");
    const segmentId = await owner.as.mutation(api.segments.mutations.create, { businessId, name: "Inactive 60 days", type: "dynamic", rules });
    expect((await t.run(ctx => ctx.db.get(segmentId)))?.countStatus).toBe("computing");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.run(ctx => ctx.db.get(segmentId))).toMatchObject({ contactCount: preview.matched, countStatus: "fresh" });
    await owner.as.mutation(api.segments.mutations.update, { businessId, segmentId, rules: { ...rules, exclude: [{ field: "consent", op: "is", value: "do_not_message" }] } });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await t.run(ctx => ctx.db.get(segmentId)))?.contactCount).toBe(2);
    const { summary } = await owner.as.query(api.segments.queries.get, { businessId, segmentId });
    expect(summary).toBe("Contacts where last interaction was more than 60 days ago, excluding those where consent is do not message.");
  });

  test("iterateSegment pages dynamic and static segments and skips deleted contacts", async () => {
    const { t, owner, businessId } = await setup();
    const ids = await seedContacts(t, businessId, Array.from({ length: 7 }, (_, index) => ({ lifecycleStage: index % 2 === 0 ? "customer" as const : "lead" as const })));
    await t.run(ctx => ctx.db.patch(ids[0], { deletedAt: NOW }));
    const dynamicId = await owner.as.mutation(api.segments.mutations.create, {
      businessId, name: "Customers", type: "dynamic", rules: { match: "all", include: [{ field: "lifecycleStage", op: "is", value: "customer" }], exclude: [] },
    });
    const collect = async (segmentId: Id<"segments">) => {
      const found: Id<"contacts">[] = [];
      let cursor: string | null = null;
      for (let step = 0; step < 10; step++) {
        const page: { contactIds: Id<"contacts">[]; cursor: string; done: boolean } = await t.run(async ctx => iterateSegment(ctx, (await ctx.db.get(segmentId))!, cursor, 2));
        found.push(...page.contactIds);
        if (page.done) break;
        cursor = page.cursor;
      }
      return found;
    };
    expect((await collect(dynamicId)).sort()).toEqual([ids[2], ids[4], ids[6]].sort());
    const staticId = await owner.as.mutation(api.segments.mutations.create, { businessId, name: "Hand picked", type: "static", contactIds: [ids[1], ids[2], ids[2]] });
    expect((await t.run(ctx => ctx.db.get(staticId)))?.contactCount).toBe(2);
    expect(await owner.as.mutation(api.segments.mutations.addContacts, { businessId, segmentId: staticId, contactIds: [ids[0 + 3], ids[1]] })).toBe(1);
    expect(await owner.as.mutation(api.segments.mutations.removeContacts, { businessId, segmentId: staticId, contactIds: [ids[1]] })).toBe(1);
    expect((await collect(staticId)).sort()).toEqual([ids[2], ids[3]].sort());
    expect((await t.run(ctx => ctx.db.get(staticId)))?.contactCount).toBe(2);
    await expectAppError(owner.as.mutation(api.segments.mutations.addContacts, { businessId, segmentId: staticId, contactIds: [ids[0]] }), "NOT_FOUND");
    await expectAppError(owner.as.mutation(api.segments.mutations.addContacts, { businessId, segmentId: dynamicId, contactIds: [ids[1]] }), "CONFLICT");
    const members = await owner.as.query(api.segments.queries.members, { businessId, segmentId: staticId, paginationOpts: { cursor: null, numItems: 10 } });
    expect(members.page.map(contact => contact._id).sort()).toEqual([ids[2], ids[3]].sort());
    expect(members.page[0]).not.toHaveProperty("customFields");
  });

  test("permissions, validation and the fail-closed rule gate", async () => {
    const { t, owner, businessId } = await setup();
    const stranger = await createUser(t, "stranger@example.com");
    const agent = await createUser(t, "agent@example.com");
    const analyst = await createUser(t, "analyst@example.com");
    await addMember(t, businessId, agent, "agent");
    await addMember(t, businessId, analyst, "analyst");
    const rule: Rule = { field: "tag", op: "has_not", value: "x" };
    const rules: Rules = { match: "all", include: [rule], exclude: [] };
    await expectAppError(stranger.as.query(api.segments.queries.preview, { businessId, rules }), "NOT_FOUND");
    await expectAppError(stranger.as.mutation(api.segments.mutations.create, { businessId, name: "S", type: "dynamic", rules }), "NOT_FOUND");
    await expectAppError(agent.as.mutation(api.segments.mutations.create, { businessId, name: "S", type: "dynamic", rules }), "FORBIDDEN");
    await expect(analyst.as.query(api.segments.queries.listForPicker, { businessId })).resolves.toEqual([]);
    await expectAppError(owner.as.mutation(api.segments.mutations.create, { businessId, name: "S", type: "dynamic", rules: { ...rules, include: [{ field: "tag", op: "near", value: "x" }] } }), "VALIDATION");
    await expectAppError(owner.as.mutation(api.segments.mutations.create, { businessId, name: " ", type: "dynamic", rules }), "VALIDATION");
    const data = await expectAppError(owner.as.mutation(api.segments.mutations.create, { businessId, name: "S", type: "dynamic", rules: { ...rules, include: [rule, rule, rule] } }), "PLAN_LIMIT");
    expect(data.feature).toBe("segment_builder");
    const segmentId = await owner.as.mutation(api.segments.mutations.create, { businessId, name: "S", type: "dynamic", rules });
    await owner.as.mutation(api.segments.mutations.archive, { businessId, segmentId });
    expect(await owner.as.query(api.segments.queries.listForPicker, { businessId })).toEqual([]);
    await expectAppError(owner.as.mutation(api.segments.mutations.update, { businessId, segmentId, name: "New" }), "CONFLICT");
    const listed = await owner.as.query(api.segments.queries.list, { businessId, includeArchived: true, paginationOpts: { cursor: null, numItems: 10 } });
    expect(listed.page).toHaveLength(1);
    const otherOwner = await createUser(t, "other@example.com");
    const other = await createWorkspace(t, otherOwner);
    await expectAppError(otherOwner.as.query(api.segments.queries.get, { businessId: other.businessId, segmentId }), "NOT_FOUND");
  });

  test("system segments are seeded once for the business industry", async () => {
    const { t, businessId } = await setup();
    await t.run(ctx => ctx.db.patch(businessId, { industry: "Real Estate" }));
    const first = await t.run(ctx => seedSystemSegments(ctx, businessId));
    expect(await t.run(ctx => seedSystemSegments(ctx, businessId))).toEqual(first);
    const keys = (await t.run(ctx => ctx.db.query("segments").collect())).map(segment => segment.systemKey);
    expect(keys).toEqual(["inactive_60_days", "birthday_this_month", "first_time_customers", "new_whatsapp_leads", "open_house_prospects"]);
    for (const segment of await t.run(ctx => ctx.db.query("segments").collect())) expect(validateRules(segment.rules), segment.name).toEqual([]);
  });
});
