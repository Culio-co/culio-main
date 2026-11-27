import { notifyHotLead } from "../notifications/events";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { fail } from "../lib/errors";
import { maskPhone, normalizePhone } from "../lib/phone";
import { CUSTOM_FIELD_KEY } from "../lib/render";
import type { ChannelType, ConsentStatus, LeadSource } from "../schema/_shared";
import { recordEvent } from "./events";
import { requireContactCapacity } from "./hooks";
import { matchTagAdded, stopRunsForContact } from "../automations/lib";
import { audit, auditActor, type Actor } from "./tenancy";
import { adjustContactCount } from "./usage";

// Spec §5.5. The only code that creates contacts or changes their phone, consent, opt-out,
// tags or deletion state. One contact per (business, E.164 phone).

export const MAX_TAG_BATCH = 200;
export { CUSTOM_FIELD_KEY } from "../lib/render";

type ContactDoc = Doc<"contacts">;
type Editable = Pick<ContactDoc,
  "phoneCountry" | "firstName" | "lastName" | "email" | "whatsapp" | "sms" | "lifecycleStage" | "leadTemperature" |
  "ownerUserId" | "branchId" | "preferredService" | "birthday" | "leadDate" | "leadBudget" | "lastVisitAt" | "lastInteractionAt" | "customFields">;

/** Fields a caller may set when creating a contact. Consent is written through setConsent semantics (logged). */
export type ContactInput = Editable & Pick<ContactDoc, "consent" | "isSample">;
/** Fields patchContact may change. `phone` is re-normalised and must stay unique. */
export type ContactPatch = Partial<Editable> & { phone?: string };


export function contactSearchText(contact: Pick<ContactDoc, "firstName" | "lastName" | "phone" | "email">): string {
  return [contact.firstName, contact.lastName, contact.phone, contact.phone.replace(/^\+/, ""), contact.email]
    .filter(Boolean).join(" ").toLowerCase().replace(/\s+/g, " ").trim();
}

export function contactDisplayName(contact: Pick<ContactDoc, "firstName" | "lastName" | "phone">): string {
  return [contact.firstName, contact.lastName].filter(Boolean).join(" ") || maskPhone(contact.phone);
}

function validateCustomFields(fields: Record<string, unknown> | undefined) {
  for (const key of Object.keys(fields ?? {})) {
    if (!CUSTOM_FIELD_KEY.test(key)) fail("VALIDATION", `"${key}" is not a valid custom field key.`, { field: "customFields" });
  }
}

async function requireBusiness(ctx: QueryCtx | MutationCtx, businessId: Id<"businesses">) {
  const business = await ctx.db.get(businessId);
  if (!business) fail("NOT_FOUND", "This workspace no longer exists.");
  return business;
}

/** A live (not deleted) contact, optionally checked against `businessId`. Throws NOT_FOUND. */
export async function requireContact(ctx: QueryCtx | MutationCtx, contactId: Id<"contacts">, businessId?: Id<"businesses">) {
  const contact = await ctx.db.get(contactId);
  if (!contact || contact.deletedAt !== undefined || (businessId && contact.businessId !== businessId)) {
    fail("NOT_FOUND", "This contact no longer exists.");
  }
  return contact;
}

/** Contact by normalised phone within a business, including soft-deleted rows. */
export async function findContactByPhone(ctx: QueryCtx | MutationCtx, businessId: Id<"businesses">, phone: string) {
  return ctx.db.query("contacts").withIndex("by_business_phone", q => q.eq("businessId", businessId).eq("phone", phone)).first();
}

async function logConsent(ctx: MutationCtx, contact: Pick<ContactDoc, "_id" | "businessId" | "phone">, change: {
  from?: ConsentStatus; to: ConsentStatus; channel?: ChannelType; source: string; actor: Actor;
}) {
  const actorType = change.actor.type === "automation" ? "system" : change.actor.type;
  await ctx.db.insert("consentEvents", {
    businessId: contact.businessId, contactId: contact._id, phone: contact.phone, from: change.from, to: change.to,
    channel: change.channel, source: change.source, actorType, actorUserId: change.actor.userId, at: Date.now(),
  });
}

/**
 * Finds the contact for `phone` or creates it. Normalises with the business country, enforces
 * uniqueness and the contact limit, and emits `contact.created`. An existing contact is
 * returned unchanged (use patchContact to update it); a soft-deleted one is restored with
 * `defaults` and counts as created.
 */
export async function upsertContactByPhone(ctx: MutationCtx, args: {
  businessId: Id<"businesses">; phone: string; defaults?: Partial<ContactInput>;
  source: LeadSource; sourceDetail?: string; sourceChannel?: ChannelType; actor: Actor;
}): Promise<{ contactId: Id<"contacts">; created: boolean }> {
  const business = await requireBusiness(ctx, args.businessId);
  const normalized = normalizePhone(args.phone, business.country);
  if (!normalized) fail("VALIDATION", "Enter a valid phone number, including the country code for international numbers.", { field: "phone" });
  const existing = await findContactByPhone(ctx, args.businessId, normalized.phone);
  if (existing && existing.deletedAt === undefined) return { contactId: existing._id, created: false };

  const defaults = args.defaults ?? {};
  validateCustomFields(defaults.customFields);
  const seededSample = defaults.isSample && args.source === "sample";
  if (!seededSample) {
    const usage = await ctx.db.query("businessUsage").withIndex("by_business", q => q.eq("businessId", args.businessId)).first();
    await requireContactCapacity(ctx, business, (usage?.contactCount ?? 0) + 1);
  }

  const now = Date.now();
  const fields = {
    phoneCountry: defaults.phoneCountry ?? normalized.country,
    firstName: defaults.firstName, lastName: defaults.lastName, email: defaults.email,
    whatsapp: defaults.whatsapp ?? "unknown", sms: defaults.sms ?? "unknown",
    lifecycleStage: defaults.lifecycleStage ?? "new_lead", leadTemperature: defaults.leadTemperature,
    ownerUserId: defaults.ownerUserId ?? null, branchId: defaults.branchId,
    source: args.source, sourceDetail: args.sourceDetail,
    consent: defaults.consent ?? { status: "unknown" as const },
    preferredService: defaults.preferredService, birthday: defaults.birthday,
    leadDate: defaults.leadDate, leadBudget: defaults.leadBudget,
    lastVisitAt: defaults.lastVisitAt, lastInteractionAt: defaults.lastInteractionAt,
    customFields: defaults.customFields ?? {}, isSample: defaults.isSample ?? false,
    updatedAt: now,
  };
  const searchText = contactSearchText({ ...fields, phone: normalized.phone });
  let contactId: Id<"contacts">;
  if (existing) {
    contactId = existing._id;
    await ctx.db.patch(contactId, { ...fields, searchText, deletedAt: undefined, createdAt: now });
  } else {
    contactId = await ctx.db.insert("contacts", {
      ...fields, businessId: args.businessId, phone: normalized.phone, searchText, tagIds: [], optOut: {}, createdAt: now,
    });
  }
  if (!seededSample) await adjustContactCount(ctx, args.businessId, 1);
  const contact = (await ctx.db.get(contactId))!;
  if (contact.consent.status !== "unknown") {
    await logConsent(ctx, contact, { to: contact.consent.status, source: contact.consent.source ?? args.source, actor: args.actor });
  }
  await recordEvent(ctx, {
    businessId: args.businessId, type: "contact.created", at: now, showInFeed: !contact.isSample,
    summary: `New contact: ${contactDisplayName(contact)}.`, contactId, actorUserId: args.actor.userId,
    source: args.source, channel: args.sourceChannel, metadata: { lifecycleStage: contact.lifecycleStage },
  });
  if (contact.leadTemperature === "hot") await notifyHotLead(ctx, contact);
  return { contactId, created: true };
}

/** Updates editable fields; maintains searchText and updatedAt; audits lifecycle changes. */
export async function patchContact(ctx: MutationCtx, contactId: Id<"contacts">, patch: ContactPatch, actor: Actor): Promise<void> {
  const contact = await requireContact(ctx, contactId);
  validateCustomFields(patch.customFields);
  const { phone: phoneInput, ...rest } = patch;
  const next: Partial<ContactDoc> = { ...rest };
  if (phoneInput !== undefined) {
    const business = await requireBusiness(ctx, contact.businessId);
    const normalized = normalizePhone(phoneInput, business.country);
    if (!normalized) fail("VALIDATION", "Enter a valid phone number, including the country code for international numbers.", { field: "phone" });
    if (normalized.phone !== contact.phone) {
      if (contact.isSample) fail("VALIDATION", "Sample phone numbers are fixed. Add a contact to use a different phone number.", { field: "phone" });
      if (await findContactByPhone(ctx, contact.businessId, normalized.phone)) {
        fail("CONFLICT", "Another contact already uses this phone number.", { field: "phone" });
      }
      next.phone = normalized.phone;
      next.phoneCountry = rest.phoneCountry ?? normalized.country;
    }
  }
  const merged = { ...contact, ...next };
  await ctx.db.patch(contactId, { ...next, searchText: contactSearchText(merged), updatedAt: Date.now() });
  if (contact.leadTemperature !== "hot" && merged.leadTemperature === "hot") await notifyHotLead(ctx, merged);
  if (patch.lifecycleStage !== undefined && patch.lifecycleStage !== contact.lifecycleStage) {
    await audit(ctx, {
      businessId: contact.businessId, ...auditActor(actor), action: "contact.lifecycle_changed", entityType: "contact",
      entityId: contactId, summary: `${contactDisplayName(merged)} moved from ${contact.lifecycleStage} to ${patch.lifecycleStage}.`,
      metadata: { from: contact.lifecycleStage, to: patch.lifecycleStage },
    });
  }
}

/** Changes consent status; writes consentEvents and the audit log. No-op when unchanged. */
export async function setConsent(ctx: MutationCtx, args: {
  contactId: Id<"contacts">; status: ConsentStatus; source: string; actor: Actor;
}): Promise<void> {
  const contact = await requireContact(ctx, args.contactId);
  if (contact.consent.status === args.status) return;
  const now = Date.now();
  await ctx.db.patch(contact._id, { consent: { status: args.status, source: args.source, capturedAt: now }, updatedAt: now });
  await logConsent(ctx, contact, { from: contact.consent.status, to: args.status, source: args.source, actor: args.actor });
  await audit(ctx, {
    businessId: contact.businessId, ...auditActor(args.actor), action: "contact.consent_changed", entityType: "contact",
    entityId: contact._id, summary: `Consent for ${contactDisplayName(contact)} changed to ${args.status}.`,
    metadata: { from: contact.consent.status, to: args.status, source: args.source },
  });
}

async function stopOpenRuns(ctx: MutationCtx, contactId: Id<"contacts">, reason: string) {
  await stopRunsForContact(ctx, contactId, reason);
}

/**
 * Opts the contact out of one channel or all: adds a suppression, stamps contact.optOut,
 * stops open automation runs, logs consent, audits and emits `contact.opted_out`.
 * Opting out of "all" also sets consent to do_not_message. Idempotent per channel.
 */
export async function optOutContact(ctx: MutationCtx, args: {
  contactId: Id<"contacts">; channel: "all" | ChannelType;
  reason: Doc<"suppressions">["reason"]; source?: string; sourceMessageId?: Id<"messages">; campaignId?: Id<"campaigns">; actor: Actor;
}): Promise<void> {
  const contact = await requireContact(ctx, args.contactId);
  const now = Date.now();
  const suppressions = await ctx.db.query("suppressions").withIndex("by_business_phone", q => q.eq("businessId", contact.businessId).eq("phone", contact.phone)).collect();
  const alreadySuppressed = suppressions.some(row => row.channel === "all" || row.channel === args.channel);
  if (!alreadySuppressed) {
    await ctx.db.insert("suppressions", {
      businessId: contact.businessId, phone: contact.phone, channel: args.channel, reason: args.reason,
      sourceMessageId: args.sourceMessageId, createdBy: args.actor.userId, createdAt: now,
    });
  }
  const channels: ChannelType[] = args.channel === "all" ? ["whatsapp", "sms"] : [args.channel];
  const optOut = { ...contact.optOut };
  for (const channel of channels) optOut[channel] = optOut[channel] ?? now;
  const consentChanged = args.channel === "all" && contact.consent.status !== "do_not_message";
  const source = args.source?.trim() || `opt_out:${args.reason}`;
  const consent = consentChanged ? { status: "do_not_message" as const, source, capturedAt: now } : contact.consent;
  if (alreadySuppressed && !consentChanged && channels.every(channel => contact.optOut[channel] !== undefined)) return;
  await ctx.db.patch(contact._id, { optOut, consent, updatedAt: now });

  await stopOpenRuns(ctx, contact._id, "opted_out");
  await logConsent(ctx, contact, {
    from: contact.consent.status, to: "do_not_message", channel: args.channel === "all" ? undefined : args.channel,
    source, actor: args.actor,
  });
  const where = args.channel === "all" ? "all channels" : args.channel === "sms" ? "SMS" : "WhatsApp";
  await audit(ctx, {
    businessId: contact.businessId, ...auditActor(args.actor), action: "contact.opted_out", entityType: "contact",
    entityId: contact._id, summary: `${contactDisplayName(contact)} opted out of ${where}.`, metadata: { channel: args.channel, reason: args.reason },
  });
  await recordEvent(ctx, {
    businessId: contact.businessId, type: "contact.opted_out", at: now, showInFeed: true,
    summary: `${contactDisplayName(contact)} opted out of ${where}.`, contactId: contact._id, messageId: args.sourceMessageId,
    campaignId: args.campaignId, actorUserId: args.actor.userId, channel: args.channel === "all" ? undefined : args.channel,
    metadata: { reason: args.reason },
  });
}

/** Reverses an opt-out for one channel or all and records explicit consent ("granted"). */
export async function optInContact(ctx: MutationCtx, args: {
  contactId: Id<"contacts">; channel: "all" | ChannelType; source: string; actor: Actor;
}): Promise<void> {
  const contact = await requireContact(ctx, args.contactId);
  const now = Date.now();
  const suppressions = await ctx.db.query("suppressions").withIndex("by_business_phone", q => q.eq("businessId", contact.businessId).eq("phone", contact.phone)).collect();
  for (const row of suppressions) {
    if (args.channel === "all" || row.channel === args.channel) await ctx.db.delete(row._id);
    else if (row.channel === "all") {
      // Keep the other channel suppressed.
      await ctx.db.delete(row._id);
      await ctx.db.insert("suppressions", { ...withoutSystemFields(row), channel: args.channel === "whatsapp" ? "sms" : "whatsapp" });
    }
  }
  const optOut = { ...contact.optOut };
  if (args.channel === "all") {
    delete optOut.whatsapp;
    delete optOut.sms;
  } else delete optOut[args.channel];
  await ctx.db.patch(contact._id, { optOut, updatedAt: now });
  if (contact.consent.status !== "granted") await setConsent(ctx, { contactId: contact._id, status: "granted", source: args.source, actor: args.actor });
  await audit(ctx, {
    businessId: contact.businessId, ...auditActor(args.actor), action: "contact.opted_in", entityType: "contact",
    entityId: contact._id, summary: `${contactDisplayName(contact)} opted back in.`, metadata: { channel: args.channel, source: args.source },
  });
}

function withoutSystemFields<T extends { _id: unknown; _creationTime: number }>(row: T): Omit<T, "_id" | "_creationTime"> {
  const { _id, _creationTime, ...rest } = row;
  void _id;
  void _creationTime;
  return rest;
}

/** Adds and removes tags on up to 200 contacts. Maintains contactTags, contact.tagIds and tag counts. */
export async function setTags(ctx: MutationCtx, args: {
  businessId: Id<"businesses">; contactIds: Id<"contacts">[]; add?: Id<"tags">[]; remove?: Id<"tags">[]; actor: Actor;
}): Promise<void> {
  const contactIds = [...new Set(args.contactIds)];
  if (contactIds.length > MAX_TAG_BATCH) fail("VALIDATION", `Tag at most ${MAX_TAG_BATCH} contacts at a time.`, { field: "contactIds" });
  const add = [...new Set(args.add ?? [])];
  const remove = [...new Set(args.remove ?? [])].filter(tagId => !add.includes(tagId));
  for (const tagId of [...add, ...remove]) {
    const tag = await ctx.db.get(tagId);
    if (!tag || tag.businessId !== args.businessId) fail("NOT_FOUND", "This tag no longer exists.");
  }
  const deltas = new Map<Id<"tags">, number>();
  const added = new Map<Id<"contacts">, Id<"tags">[]>();
  const now = Date.now();
  for (const contactId of contactIds) {
    const contact = await requireContact(ctx, contactId, args.businessId);
    const current = new Set(contact.tagIds);
    for (const tagId of add) {
      if (current.has(tagId)) continue;
      current.add(tagId);
      await ctx.db.insert("contactTags", { businessId: args.businessId, contactId, tagId });
      deltas.set(tagId, (deltas.get(tagId) ?? 0) + 1);
      added.set(contactId, [...(added.get(contactId) ?? []), tagId]);
    }
    if (remove.some(tagId => current.has(tagId))) {
      const links = await ctx.db.query("contactTags").withIndex("by_contact", q => q.eq("contactId", contactId)).collect();
      for (const link of links) {
        if (!remove.includes(link.tagId)) continue;
        await ctx.db.delete(link._id);
        if (current.delete(link.tagId)) deltas.set(link.tagId, (deltas.get(link.tagId) ?? 0) - 1);
      }
    }
    if (current.size !== contact.tagIds.length || contact.tagIds.some(tagId => !current.has(tagId))) {
      await ctx.db.patch(contactId, { tagIds: [...current], updatedAt: now });
    }
  }
  // tag_added automations (§7.6). Tags added by an automation don't trigger others, to avoid loops.
  if (args.actor.type !== "automation") {
    for (const [contactId, tagIds] of added) await matchTagAdded(ctx, args.businessId, contactId, tagIds);
  }
  for (const [tagId, delta] of deltas) {
    if (delta === 0) continue;
    const tag = (await ctx.db.get(tagId))!;
    await ctx.db.patch(tagId, { contactCount: Math.max(0, tag.contactCount + delta) });
  }
}

/** Soft-deletes: clears personal fields and tags, keeps the phone and suppressions, stops runs, audits. */
export async function softDeleteContact(ctx: MutationCtx, contactId: Id<"contacts">, actor: Actor): Promise<void> {
  const contact = await requireContact(ctx, contactId);
  if (contact.tagIds.length > 0) await setTags(ctx, { businessId: contact.businessId, contactIds: [contactId], remove: contact.tagIds, actor });
  const now = Date.now();
  await ctx.db.patch(contactId, {
    deletedAt: now, firstName: undefined, lastName: undefined, email: undefined, customFields: {},
    preferredService: undefined, birthday: undefined, leadDate: undefined, leadBudget: undefined,
    tagIds: [], searchText: contactSearchText({ phone: contact.phone }), updatedAt: now,
  });
  await stopOpenRuns(ctx, contactId, "contact_deleted");
  if (!contact.isSample || contact.source !== "sample") await adjustContactCount(ctx, contact.businessId, -1);
  await audit(ctx, {
    businessId: contact.businessId, ...auditActor(actor), action: "contact.deleted", entityType: "contact",
    entityId: contactId, summary: `Deleted contact ${maskPhone(contact.phone)}.`,
  });
}
