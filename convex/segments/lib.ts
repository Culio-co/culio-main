import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { fail } from "../lib/errors";
import { readMessagingSettings } from "../messaging/lib";
import { matchesRules, needsFacts, validateRules, type EvalContext, type Facts, type Rules } from "./rules";

// Spec §7.4 segments/lib.ts: evaluateContact, validateRules (re-exported), describeRules
// (re-exported) and iterateSegment for campaigns and bulk actions.

export { describeRules, validateRules } from "./rules";
export const MAX_PAGE_SIZE = 500;

type Ctx = QueryCtx | MutationCtx;

export function requireValidRules(rules: Rules) {
  const errors = validateRules(rules);
  if (errors.length > 0) fail("VALIDATION", errors[0], { field: "rules" });
}

async function loadFacts(ctx: Ctx, contact: Doc<"contacts">, wanted: ReturnType<typeof needsFacts>): Promise<Facts> {
  const facts: Facts = { campaignReplies: {}, conversionTimes: [] };
  for (const campaignId of wanted.campaignIds) {
    const id = ctx.db.normalizeId("campaigns", campaignId);
    const recipient = id
      ? await ctx.db.query("campaignRecipients").withIndex("by_campaign_contact", q => q.eq("campaignId", id).eq("contactId", contact._id)).first()
      : null;
    if (!recipient || recipient.repliedAt === undefined) {
      facts.campaignReplies[campaignId] = null;
      continue;
    }
    const sentAt = recipient.messageId ? (await ctx.db.get(recipient.messageId))?.createdAt ?? 0 : 0;
    const conversation = await ctx.db.query("conversations").withIndex("by_business_contact", q => q.eq("businessId", contact.businessId).eq("contactId", contact._id)).first();
    const inbound = conversation
      ? await ctx.db.query("messages").withIndex("by_conversation", q => q.eq("conversationId", conversation._id).gte("createdAt", sentAt)).take(50)
      : [];
    facts.campaignReplies[campaignId] = inbound.filter(message => message.direction === "inbound").map(message => message.body);
  }
  if (wanted.conversions) {
    const conversions = await ctx.db.query("conversions").withIndex("by_contact", q => q.eq("contactId", contact._id)).take(200);
    facts.conversionTimes = conversions.map(conversion => conversion.at);
  }
  return facts;
}

export type ContactEvaluator = (contact: Doc<"contacts">) => Promise<boolean>;

/** Evaluator for many contacts of one business (business and settings loaded once). */
export async function makeEvaluator(ctx: Ctx, businessId: Id<"businesses">, rules: Rules, now = Date.now()): Promise<ContactEvaluator> {
  const business = await ctx.db.get(businessId);
  if (!business) fail("NOT_FOUND", "This workspace no longer exists.");
  const settings = await readMessagingSettings(ctx, businessId);
  const evalCtx: EvalContext = { now, timeZone: business.timezone, marketingRequiresExplicitConsent: settings.consent.marketingRequiresExplicitConsent };
  const wanted = needsFacts(rules);
  const lookups = wanted.campaignIds.length > 0 || wanted.conversions;
  return async contact => {
    if (contact.businessId !== businessId) return false;
    const facts = lookups ? await loadFacts(ctx, contact, wanted) : undefined;
    return matchesRules(contact, rules, evalCtx, facts);
  };
}

/** Spec signature: whether `contact` is in a segment with `rules` at `now`. */
export async function evaluateContact(ctx: Ctx, contact: Doc<"contacts">, rules: Rules, now = Date.now()): Promise<boolean> {
  return (await makeEvaluator(ctx, contact.businessId, rules, now))(contact);
}

/**
 * One page of a segment's members: static segments page `segmentMembers`, dynamic ones page
 * contacts newest first and evaluate the rules, so a page can hold fewer ids than `pageSize`.
 * Deleted contacts are never returned. Call once per transaction (Convex allows one paginate).
 */
export async function iterateSegment(ctx: Ctx, segment: Doc<"segments">, cursor: string | null, pageSize: number) {
  const numItems = Math.max(1, Math.min(pageSize, MAX_PAGE_SIZE));
  if (segment.type === "static") {
    const page = await ctx.db.query("segmentMembers").withIndex("by_segment", q => q.eq("segmentId", segment._id)).paginate({ cursor, numItems });
    const contactIds: Id<"contacts">[] = [];
    for (const row of page.page) {
      const contact = await ctx.db.get(row.contactId);
      if (contact && contact.deletedAt === undefined) contactIds.push(row.contactId);
    }
    return { contactIds, cursor: page.continueCursor, done: page.isDone };
  }
  const evaluate = await makeEvaluator(ctx, segment.businessId, segment.rules);
  const page = await ctx.db.query("contacts").withIndex("by_business_created", q => q.eq("businessId", segment.businessId)).order("desc").paginate({ cursor, numItems });
  const contactIds: Id<"contacts">[] = [];
  for (const contact of page.page) if (await evaluate(contact)) contactIds.push(contact._id);
  return { contactIds, cursor: page.continueCursor, done: page.isDone };
}

export type SystemSegment = { systemKey: string; name: string; description: string; rules: Rules; industries?: string[] };

/** §7.4 system segments (each within the basic 2-rule limit). "High spenders" waits for conversion values (A2.x). */
export const SYSTEM_SEGMENTS: SystemSegment[] = [
  { systemKey: "inactive_60_days", name: "Inactive 60 days", description: "Customers you haven't heard from in two months.",
    rules: { match: "all", include: [{ field: "lastInteractionAt", op: "more_than_days_ago", value: 60 }], exclude: [] } },
  { systemKey: "birthday_this_month", name: "Birthday this month", description: "Contacts celebrating a birthday this month.",
    rules: { match: "all", include: [{ field: "birthday", op: "this_month" }], exclude: [] } },
  { systemKey: "first_time_customers", name: "First-time customers", description: "Customers added in the last 90 days.",
    rules: { match: "all", include: [{ field: "lifecycleStage", op: "is", value: "customer" }, { field: "createdAt", op: "less_than_days_ago", value: 90 }], exclude: [] } },
  { systemKey: "new_whatsapp_leads", name: "New WhatsApp leads", description: "New leads who reached you on WhatsApp.",
    rules: { match: "all", include: [{ field: "lifecycleStage", op: "is", value: "new_lead" }, { field: "channel", op: "has_whatsapp" }], exclude: [] } },
  { systemKey: "open_house_prospects", name: "Open house prospects", description: "Leads interested in viewings.", industries: ["Real Estate"],
    rules: { match: "all", include: [{ field: "lifecycleStage", op: "is", value: ["new_lead", "lead"] }, { field: "preferredService", op: "contains", value: "viewing" }], exclude: [] } },
  { systemKey: "course_enquiries_not_applied", name: "Course enquiries not applied", description: "Enquiries that haven't converted.", industries: ["Education or training"],
    rules: { match: "all", include: [{ field: "lifecycleStage", op: "is", value: ["new_lead", "lead"] }, { field: "conversion", op: "not_converted" }], exclude: [] } },
  { systemKey: "ac_service_due", name: "AC service due", description: "Customers whose last visit was over six months ago.", industries: ["HVAC", "Home services"],
    rules: { match: "all", include: [{ field: "lastVisitAt", op: "more_than_days_ago", value: 180 }, { field: "preferredService", op: "contains", value: "AC" }], exclude: [] } },
];

/** Seeds the system segments for the business industry (B's bootstrap calls this). Idempotent by systemKey. */
export async function seedSystemSegments(ctx: MutationCtx, businessId: Id<"businesses">): Promise<Id<"segments">[]> {
  const business = await ctx.db.get(businessId);
  if (!business) fail("NOT_FOUND", "This workspace no longer exists.");
  const existing = await ctx.db.query("segments").withIndex("by_business", q => q.eq("businessId", businessId)).take(500);
  const ids: Id<"segments">[] = [];
  const now = Date.now();
  for (const segment of SYSTEM_SEGMENTS) {
    if (segment.industries && !segment.industries.includes(business.industry ?? "")) continue;
    const found = existing.find(row => row.systemKey === segment.systemKey);
    ids.push(found?._id ?? await ctx.db.insert("segments", {
      businessId, name: segment.name, description: segment.description, type: "dynamic", rules: segment.rules,
      contactCount: 0, countStatus: "stale", systemKey: segment.systemKey, createdBy: "system", createdAt: now, updatedAt: now,
    }));
  }
  return ids;
}
