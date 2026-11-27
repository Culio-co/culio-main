import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { seedDemo, TEMPLATE_CATEGORIES, validateTemplate, type TemplateDraft } from "../convex/templates/lib";
import { DEFAULT_SEED, INDUSTRY_SEED, SYSTEM_TEMPLATES } from "../convex/templates/system";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex } from "./helpers/workspace";

beforeEach(() => vi.useFakeTimers({ now: Date.parse("2026-11-25T12:00:00Z") }));
afterEach(() => vi.useRealTimers());

async function setup() {
  const t = setupConvex();
  const owner = await createUser(t, "owner@example.com");
  const ws = await createWorkspace(t, owner);
  return { t, owner, ...ws };
}

const whatsappDraft = {
  name: "Spring promo", category: "promo", channel: "whatsapp" as const, body: "Hi {{first_name}}, spring offers are here at {{business_name}}.",
  buttons: [{ type: "quick_reply" as const, text: "Tell me more" }],
};

describe("catalog and validation", () => {
  test("the system catalog has at least 24 valid, unique entries and every seed key exists", () => {
    expect(SYSTEM_TEMPLATES.length).toBeGreaterThanOrEqual(24);
    expect(new Set(SYSTEM_TEMPLATES.map(template => template.systemKey)).size).toBe(SYSTEM_TEMPLATES.length);
    for (const template of SYSTEM_TEMPLATES) {
      const { errors } = validateTemplate({ ...template, language: "en", buttons: template.buttons ?? [] });
      expect(errors, template.systemKey).toEqual([]);
    }
    const keys = new Set(SYSTEM_TEMPLATES.map(template => template.systemKey));
    for (const seed of [DEFAULT_SEED, ...Object.values(INDUSTRY_SEED)]) {
      expect(seed).toHaveLength(6);
      for (const key of seed) expect(keys.has(key), key).toBe(true);
    }
    for (const name of ["Beauty winback", "Restaurant promo", "Rainy day promo", "Real estate lead qualification", "Open house follow-up",
      "Home service quote request", "AC servicing reminder", "Education admissions follow-up", "Course admissions follow-up", "Review request",
      "Referral request", "Appointment reminder", "New enquiry follow-up", "Birthday offer", "Payment reminder", "Post-service follow-up",
      "Event invite", "New service announcement"]) {
      expect(SYSTEM_TEMPLATES.some(template => template.name === name), name).toBe(true);
    }
  });

  test("validateTemplate enforces the editor rules", () => {
    const base: TemplateDraft = { ...whatsappDraft, language: "en", waCategory: "marketing" };
    const fieldsOf = (draft: Partial<TemplateDraft>) => validateTemplate({ ...base, ...draft }).errors.map(error => error.field);
    expect(fieldsOf({})).toEqual([]);
    expect(fieldsOf({ name: " " })).toEqual(["name"]);
    expect(fieldsOf({ category: "spam" })).toEqual(["category"]);
    expect(fieldsOf({ body: "Hi {{nickname}}." })).toEqual(["body"]);
    expect(fieldsOf({ body: "Hi {{custom.vip_level}}." })).toEqual([]);
    expect(fieldsOf({ body: "x".repeat(1_025) })).toEqual(["body"]);
    expect(fieldsOf({ body: "{{first_name}}, hello" })).toEqual(["body"]);
    expect(fieldsOf({ body: "Hello {{first_name}}" })).toEqual(["body"]);
    expect(fieldsOf({ body: "Hello {{first_name}}", waCategory: "utility" })).toEqual([]);
    expect(fieldsOf({ buttons: Array.from({ length: 4 }, () => ({ type: "quick_reply" as const, text: "A" })) })).toEqual(["buttons"]);
    expect(fieldsOf({ buttons: [{ type: "quick_reply", text: "A" }, { type: "url", text: "B", value: "https://x.test" }] })).toEqual(["buttons"]);
    expect(fieldsOf({ buttons: [{ type: "call", text: "Call" }] })).toEqual(["buttons"]);
    expect(fieldsOf({ channel: "sms", buttons: [{ type: "quick_reply", text: "A" }] })).toEqual(["buttons"]);
    expect(validateTemplate({ ...base, channel: "sms", buttons: [], body: "x".repeat(500) }).warnings[0]).toMatch(/4 segments/);
    expect(TEMPLATE_CATEGORIES).toContain("lead_qualification");
  });
});

describe("template lifecycle", () => {
  test("SMS templates are approved on save; WhatsApp templates go through demo approval", async () => {
    const { t, owner, businessId } = await setup();
    const smsId = await owner.as.mutation(api.templates.mutations.create, { businessId, name: "Reminder", category: "appointment_reminder", channel: "sms", body: "See you soon at {{business_name}}." });
    expect((await t.run(ctx => ctx.db.get(smsId)))?.status).toBe("approved");
    await expectAppError(owner.as.mutation(api.templates.mutations.submit, { businessId, templateId: smsId }), "CONFLICT");

    const waId = await owner.as.mutation(api.templates.mutations.create, { businessId, ...whatsappDraft });
    expect(await t.run(ctx => ctx.db.get(waId))).toMatchObject({ status: "draft", variables: ["first_name", "business_name"], waCategory: "marketing", createdBy: owner.id });
    await owner.as.mutation(api.templates.mutations.submit, { businessId, templateId: waId });
    expect((await t.run(ctx => ctx.db.get(waId)))?.status).toBe("submitted");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await t.run(ctx => ctx.db.get(waId)))?.status).toBe("approved");
    const events = await t.run(ctx => ctx.db.query("events").collect());
    expect(events).toMatchObject([{ type: "template.status_changed", summary: 'Template "Spring promo" was approved.' }]);
  });

  test("a template promising a guarantee is rejected with a reason and can be fixed and resubmitted", async () => {
    const { t, owner, businessId } = await setup();
    const id = await owner.as.mutation(api.templates.mutations.create, { businessId, ...whatsappDraft, body: "We guarantee results at {{business_name}}, {{first_name}}!" });
    await owner.as.mutation(api.templates.mutations.submit, { businessId, templateId: id });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const rejected = await t.run(ctx => ctx.db.get(id));
    expect(rejected?.status).toBe("rejected");
    expect(rejected?.rejectionReason).toMatch(/guarantee/);
    expect(await t.run(ctx => ctx.db.query("notifications").collect())).toMatchObject([
      { userId: owner.id, type: "template_rejected", title: 'Template "Spring promo" rejected', href: `/dashboard/templates/${id}`, severity: "warning" },
    ]);
    const picker = await owner.as.query(api.templates.queries.listForPicker, { businessId, channel: "whatsapp", approvedOnly: true });
    expect(picker).toEqual([]);
    expect(await owner.as.mutation(api.templates.mutations.update, { businessId, templateId: id, ...whatsappDraft })).toBe(id);
    const edited = await t.run(ctx => ctx.db.get(id));
    expect(edited?.status).toBe("draft");
    expect(edited).not.toHaveProperty("rejectionReason");
    await owner.as.mutation(api.templates.mutations.submit, { businessId, templateId: id });
    await expectAppError(owner.as.mutation(api.templates.mutations.update, { businessId, templateId: id, ...whatsappDraft }), "CONFLICT");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await t.run(ctx => ctx.db.get(id)))?.status).toBe("approved");
  });

  test("editing an approved WhatsApp template creates a new draft version", async () => {
    const { t, owner, businessId } = await setup();
    const id = await owner.as.mutation(api.templates.mutations.create, { businessId, ...whatsappDraft });
    await t.run(ctx => ctx.db.patch(id, { status: "approved" }));
    const next = await owner.as.mutation(api.templates.mutations.update, { businessId, templateId: id, ...whatsappDraft, body: "Hi {{first_name}}, new offers at {{business_name}}." });
    expect(next).not.toBe(id);
    expect((await t.run(ctx => ctx.db.get(id)))?.status).toBe("approved");
    expect(await t.run(ctx => ctx.db.get(next))).toMatchObject({ status: "draft", body: "Hi {{first_name}}, new offers at {{business_name}}." });
  });

  test("submitting needs a connected demo WhatsApp channel", async () => {
    const { t, owner, businessId, whatsappChannelId } = await setup();
    const id = await owner.as.mutation(api.templates.mutations.create, { businessId, ...whatsappDraft });
    await t.run(ctx => ctx.db.patch(whatsappChannelId, { status: "disconnected" }));
    await expectAppError(owner.as.mutation(api.templates.mutations.submit, { businessId, templateId: id }), "CHANNEL_NOT_READY");
    await t.run(ctx => ctx.db.patch(whatsappChannelId, { status: "connected", provider: "meta_cloud" }));
    await expectAppError(owner.as.mutation(api.templates.mutations.submit, { businessId, templateId: id }), "CHANNEL_NOT_READY");
  });

  test("permissions: non-members get NOT_FOUND, agents can read but not manage", async () => {
    const { t, owner, businessId } = await setup();
    const id = await owner.as.mutation(api.templates.mutations.create, { businessId, ...whatsappDraft });
    const stranger = await createUser(t, "stranger@example.com");
    const agent = await createUser(t, "agent@example.com");
    await addMember(t, businessId, agent, "agent");
    await expectAppError(stranger.as.query(api.templates.queries.get, { businessId, templateId: id }), "NOT_FOUND");
    await expectAppError(stranger.as.mutation(api.templates.mutations.create, { businessId, ...whatsappDraft }), "NOT_FOUND");
    expect((await agent.as.query(api.templates.queries.get, { businessId, templateId: id })).template._id).toBe(id);
    for (const call of [
      agent.as.mutation(api.templates.mutations.create, { businessId, ...whatsappDraft }),
      agent.as.mutation(api.templates.mutations.submit, { businessId, templateId: id }),
      agent.as.mutation(api.templates.mutations.archive, { businessId, templateId: id }),
      agent.as.mutation(api.templates.mutations.useSystem, { businessId, systemKey: "birthday_offer" }),
    ]) await expectAppError(call, "FORBIDDEN");
    const otherOwner = await createUser(t, "other@example.com");
    const other = await createWorkspace(t, otherOwner);
    await expectAppError(otherOwner.as.mutation(api.templates.mutations.archive, { businessId: other.businessId, templateId: id }), "NOT_FOUND");
    await expectAppError(owner.as.mutation(api.templates.mutations.create, { businessId, ...whatsappDraft, body: "Hi {{nickname}}." }), "VALIDATION");
  });

  test("library clones are independent; duplicate, archive and list behave", async () => {
    const { t, owner, businessId } = await setup();
    const clone = await owner.as.mutation(api.templates.mutations.useSystem, { businessId, systemKey: "birthday_offer" });
    expect(await t.run(ctx => ctx.db.get(clone))).toMatchObject({ systemKey: "birthday_offer", status: "draft", channel: "both", createdBy: owner.id });
    await t.run(ctx => ctx.db.patch(clone, { body: "Changed {{first_name}}." }));
    expect(SYSTEM_TEMPLATES.find(template => template.systemKey === "birthday_offer")?.body).toMatch(/^Happy birthday/);
    const library = await owner.as.query(api.templates.queries.library, { businessId, category: "birthday" });
    expect(library).toMatchObject([{ systemKey: "birthday_offer", inBusiness: true }]);
    const copy = await owner.as.mutation(api.templates.mutations.duplicate, { businessId, templateId: clone });
    expect((await t.run(ctx => ctx.db.get(copy)))?.name).toBe("Copy of Birthday offer");
    await owner.as.mutation(api.templates.mutations.archive, { businessId, templateId: copy });
    const page = await owner.as.query(api.templates.queries.list, { businessId, paginationOpts: { cursor: null, numItems: 10 } });
    expect(page.page.map(template => template._id)).toEqual([clone]);
    const archived = await owner.as.query(api.templates.queries.list, { businessId, status: "archived", paginationOpts: { cursor: null, numItems: 10 } });
    expect(archived.page.map(template => template._id)).toEqual([copy]);
  });

  test("seedDemo clones six approved industry templates once; the SMS picker uses the SMS body", async () => {
    const { t, owner, businessId } = await setup();
    await t.run(ctx => ctx.db.patch(businessId, { industry: "Beauty, grooming, and wellness" }));
    const first = await t.run(ctx => seedDemo(ctx, businessId));
    const second = await t.run(ctx => seedDemo(ctx, businessId));
    expect(second).toEqual(first);
    const rows = await t.run(ctx => ctx.db.query("templates").collect());
    expect(rows).toHaveLength(6);
    expect(rows.every(row => row.status === "approved" && row.createdBy === "system")).toBe(true);
    expect(rows.map(row => row.systemKey)).toEqual(INDUSTRY_SEED["Beauty, grooming, and wellness"]);
    const sms = await owner.as.query(api.templates.queries.listForPicker, { businessId, channel: "sms", approvedOnly: true });
    const winback = sms.find(template => template.name === "Beauty winback");
    expect(winback?.body).toBe("Hi {{first_name}}, we miss you at {{business_name}}! Book this week for 15% off.");
    expect(sms.some(template => template.channel === "whatsapp")).toBe(false);
  });
});
