import { v } from "convex/values";
import { mutation, type MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import {
  consentStatus,
  type ConsentStatus,
  lifecycleStage,
  leadTemperature,
  fieldValue,
  lit,
} from "../schema/_shared";
import {
  requirePermission,
  findActiveMember,
  type Actor,
} from "../core/tenancy";
import * as core from "../core/contacts";
import { requireFeature } from "../plans/lib";
import { fail } from "../lib/errors";
import { isDayKey } from "../lib/time";
import { bulkArgs, bulkResult, startBulk } from "./internal";
import { businessId, contactId } from "./lib";
const availability = v.optional(lit("yes", "no", "unknown"));
const fields = v.object({
  firstName: v.optional(v.string()),
  lastName: v.optional(v.string()),
  email: v.optional(v.string()),
  whatsapp: availability,
  sms: availability,
  lifecycleStage: v.optional(lifecycleStage),
  leadTemperature: v.optional(leadTemperature),
  ownerUserId: v.optional(v.union(v.null(), v.string())),
  branchId: v.optional(v.id("branches")),
  birthday: v.optional(v.string()),
  lastVisitAt: v.optional(v.number()),
  preferredService: v.optional(v.string()),
  leadDate: v.optional(v.string()),
  leadBudget: v.optional(v.string()),
  customFields: v.optional(v.record(v.string(), fieldValue)),
});
const ids = { businessId, contactId };
const clearable = lit("firstName", "lastName", "email", "branchId", "preferredService", "birthday", "lastVisitAt", "leadTemperature", "leadDate", "leadBudget");
const channel = lit("all", "whatsapp", "sms");
async function editor(
  ctx: MutationCtx,
  businessId: Id<"businesses">,
  contactId?: Id<"contacts">,
) {
  const { user, business } = await requirePermission(
    ctx,
    businessId,
    "contacts.edit",
  );
  const contact = contactId
    ? await core.requireContact(ctx, contactId, businessId)
    : null;
  return {
    business,
    contact,
    actor: { type: "user" as const, userId: user._id },
  };
}
async function validate(
  ctx: MutationCtx,
  business: Doc<"businesses">,
  data: core.ContactPatch,
) {
  if (
    data.ownerUserId != null &&
    !(await findActiveMember(ctx, business._id, data.ownerUserId))
  )
    fail("NOT_FOUND", "Owner unavailable.");
  if (
    data.branchId &&
    (await ctx.db.get(data.branchId))?.businessId !== business._id
  )
    fail("NOT_FOUND", "Branch unavailable.");
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))
    fail("VALIDATION", "Enter a valid email.");
  if (data.birthday !== undefined && !isDayKey("2000-" + data.birthday))
    fail("VALIDATION", "Enter a valid birthday in MM-DD format.");
  if (data.lastVisitAt !== undefined && !Number.isFinite(data.lastVisitAt))
    fail("VALIDATION", "Enter a valid last visit date.");
  if (data.leadDate !== undefined && !isDayKey(data.leadDate))
    fail("VALIDATION", "Enter a valid requested date.");
  if (data.leadBudget !== undefined && (!data.leadBudget.trim() || data.leadBudget.length > 100))
    fail("VALIDATION", "Enter a budget up to 100 characters.");
  if (data.customFields) {
    await requireFeature(ctx, business, "custom_fields");
    const definitions = await ctx.db
      .query("customFields")
      .withIndex("by_business", (q) => q.eq("businessId", business._id))
      .collect();
    for (const [key, value] of Object.entries(data.customFields)) {
      const definition = definitions.find(
        (d) => d.key === key && !d.archivedAt,
      );
      if (!definition) fail("VALIDATION", "Unknown custom field: " + key);
      if (value === null) continue;
      const valid =
        definition.type === "select"
          ? typeof value === "string" && definition.options?.includes(value)
          : definition.type === "date"
            ? typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
            : typeof value ===
              (definition.type === "text" ? "string" : definition.type);
      if (!valid) fail("VALIDATION", "Invalid value for " + definition.label);
    }
  }
}
async function writeConsent(
  ctx: MutationCtx,
  contactId: Id<"contacts">,
  consent: {
    status: ConsentStatus;
    source: string;
  },
  actor: Actor,
) {
  const source = consent.source.trim();
  if (!source) fail("VALIDATION", "Choose a consent source.");
  if (consent.status === "do_not_message")
    return core.optOutContact(ctx, {
      contactId,
      channel: "all",
      reason: "manual",
      source,
      actor,
    });
  return core.setConsent(ctx, {
    contactId,
    status: consent.status,
    source,
    actor,
  });
}
export const create = mutation({
  args: {
    businessId,
    phone: v.string(),
    fields: v.optional(fields),
    consent: v.optional(
      v.object({ status: consentStatus, source: v.string() }),
    ),
  },
  returns: contactId,
  handler: async (ctx, a) => {
    const { actor, business } = await editor(ctx, a.businessId);
    await validate(ctx, business, a.fields ?? {});
    const r = await core.upsertContactByPhone(ctx, {
      businessId: a.businessId,
      phone: a.phone,
      defaults: a.fields,
      source: "manual",
      actor,
    });
    if (!r.created)
      fail("CONFLICT", "This phone number already belongs to a contact.", {
        contactId: r.contactId,
      });
    if (a.consent) await writeConsent(ctx, r.contactId, a.consent, actor);

    return r.contactId;
  },
});
export const update = mutation({
  args: { ...ids, phone: v.optional(v.string()), fields, clear: v.optional(v.array(clearable)) },
  returns: v.null(),
  handler: async (ctx, a) => {
    const { actor, business, contact } = await editor(
      ctx,
      a.businessId,
      a.contactId,
    );
    await validate(ctx, business, a.fields);
    await core.patchContact(
      ctx,
      a.contactId,
      {
        ...a.fields,
        ...Object.fromEntries((a.clear ?? []).map(field => [field, undefined])),
        ...(a.phone !== undefined ? { phone: a.phone } : {}),
        ...(a.fields.customFields
          ? {
              customFields: {
                ...contact?.customFields,
                ...a.fields.customFields,
              },
            }
          : {}),
      },
      actor,
    );
    return null;
  },
});
export const setConsent = mutation({
  args: { ...ids, status: consentStatus, source: v.string() },
  returns: v.null(),
  handler: async (ctx, a) => {
    const { actor } = await editor(ctx, a.businessId, a.contactId);
    await writeConsent(ctx, a.contactId, a, actor);
    return null;
  },
});
export const optOut = mutation({
  args: { ...ids, channel, source: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, a) => {
    const { actor } = await editor(ctx, a.businessId, a.contactId);
    if (a.source !== undefined && !a.source.trim()) fail("VALIDATION", "Choose a consent source.");
    await core.optOutContact(ctx, { ...a, reason: "manual", actor });
    return null;
  },
});
export const optIn = mutation({
  args: { ...ids, channel, source: v.string() },
  returns: v.null(),
  handler: async (ctx, a) => {
    const { actor } = await editor(ctx, a.businessId, a.contactId);
    if (!a.source.trim()) fail("VALIDATION", "Choose a consent source.");
    await core.optInContact(ctx, { ...a, actor });
    return null;
  },
});
export const addNote = mutation({
  args: { ...ids, body: v.string() },
  returns: v.id("contactNotes"),
  handler: async (ctx, a) => {
    const { actor } = await editor(ctx, a.businessId, a.contactId);
    const body = a.body.trim();
    if (!body || body.length > 10000)
      fail("VALIDATION", "Enter a note of 1–10,000 characters.");
    return ctx.db.insert("contactNotes", {
      ...a,
      body,
      authorUserId: actor.userId,
      createdAt: Date.now(),
    });
  },
});
export const deleteNote = mutation({
  args: { ...ids, noteId: v.id("contactNotes") },
  returns: v.null(),
  handler: async (ctx, a) => {
    await editor(ctx, a.businessId, a.contactId);
    const note = await ctx.db.get(a.noteId);
    if (
      !note ||
      note.businessId !== a.businessId ||
      note.contactId !== a.contactId
    )
      fail("NOT_FOUND", "Note unavailable.");
    await ctx.db.delete(note._id);
    return null;
  },
});
export const bulk = mutation({
  args: bulkArgs,
  returns: bulkResult,
  handler: startBulk,
});
