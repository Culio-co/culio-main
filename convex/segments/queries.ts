import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { requirePermission } from "../core/tenancy";
import { readUsage } from "../core/usage";
import { fail } from "../lib/errors";
import { readMessagingSettings } from "../messaging/lib";
import { segmentRules } from "../schema/segments";
import { iterateSegment, makeEvaluator, requireValidRules } from "./lib";
import { describeRules, type RuleLabels, type Rules } from "./rules";

// Spec §7.4 `[contacts.view]`.

export const PREVIEW_SCAN = 1_000;

/** Contact fields segment screens show (never custom fields or notes). */
export function contactSummary(contact: Doc<"contacts">) {
  return {
    _id: contact._id, firstName: contact.firstName, lastName: contact.lastName, phone: contact.phone,
    whatsapp: contact.whatsapp, sms: contact.sms, lifecycleStage: contact.lifecycleStage, consent: contact.consent.status,
    tagIds: contact.tagIds, lastInteractionAt: contact.lastInteractionAt,
  };
}

async function requireSegment(ctx: QueryCtx, businessId: Id<"businesses">, segmentId: Id<"segments">) {
  const segment = await ctx.db.get(segmentId);
  if (!segment || segment.businessId !== businessId) fail("NOT_FOUND", "This segment no longer exists.");
  return segment;
}

async function labelsFor(ctx: QueryCtx, businessId: Id<"businesses">, rules: Rules): Promise<RuleLabels> {
  const labels: Required<RuleLabels> = { tags: {}, campaigns: {}, members: {}, branches: {} };
  for (const rule of [...rules.include, ...rules.exclude]) {
    const value = rule.op === "reply_contains" ? (rule.value as { campaignId?: string })?.campaignId : rule.value;
    if (typeof value !== "string") continue;
    if (rule.field === "tag") {
      const id = ctx.db.normalizeId("tags", value);
      const tag = id ? await ctx.db.get(id) : null;
      if (tag?.businessId === businessId) labels.tags[value] = tag.name;
    } else if (rule.field === "campaignReply") {
      const id = ctx.db.normalizeId("campaigns", value);
      const campaign = id ? await ctx.db.get(id) : null;
      if (campaign?.businessId === businessId) labels.campaigns[value] = campaign.name;
    } else if (rule.field === "branch") {
      const id = ctx.db.normalizeId("branches", value);
      const branch = id ? await ctx.db.get(id) : null;
      if (branch?.businessId === businessId) labels.branches[value] = branch.name;
    } else if (rule.field === "owner") {
      const member = await ctx.db.query("businessMembers").withIndex("by_business_user", q => q.eq("businessId", businessId).eq("userId", value)).first();
      if (member) labels.members[value] = member.name;
    }
  }
  return labels;
}

export const list = query({
  args: { businessId: v.id("businesses"), includeArchived: v.optional(v.boolean()), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { businessId, includeArchived, paginationOpts }) => {
    await requirePermission(ctx, businessId, "contacts.view");
    const base = ctx.db.query("segments").withIndex("by_business", q => q.eq("businessId", businessId)).order("desc");
    return (includeArchived ? base : base.filter(q => q.eq(q.field("archivedAt"), undefined))).paginate(paginationOpts);
  },
});

export const get = query({
  args: { businessId: v.id("businesses"), segmentId: v.id("segments") },
  handler: async (ctx, { businessId, segmentId }) => {
    await requirePermission(ctx, businessId, "contacts.view");
    const segment = await requireSegment(ctx, businessId, segmentId);
    const summary = segment.type === "static" ? "Contacts added to this list by hand or from an upload." : describeRules(segment.rules, await labelsFor(ctx, businessId, segment.rules));
    return { segment, summary };
  },
});

/** For SegmentPicker: active segments, newest first. */
export const listForPicker = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    await requirePermission(ctx, businessId, "contacts.view");
    const rows = await ctx.db.query("segments").withIndex("by_business", q => q.eq("businessId", businessId)).order("desc").take(200);
    return rows.filter(row => row.archivedAt === undefined).slice(0, 100).map(row => ({
      _id: row._id, name: row.name, type: row.type, contactCount: row.contactCount, countStatus: row.countStatus, systemKey: row.systemKey,
    }));
  },
});

/** Members page. Dynamic segments page contacts and filter, so a page may be shorter than requested. */
export const members = query({
  args: { businessId: v.id("businesses"), segmentId: v.id("segments"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { businessId, segmentId, paginationOpts }) => {
    await requirePermission(ctx, businessId, "contacts.view");
    const segment = await requireSegment(ctx, businessId, segmentId);
    const page = await iterateSegment(ctx, segment, paginationOpts.cursor, paginationOpts.numItems);
    const contacts = [];
    for (const id of page.contactIds) {
      const contact = await ctx.db.get(id);
      if (contact) contacts.push(contactSummary(contact));
    }
    return { page: contacts, continueCursor: page.cursor, isDone: page.done };
  },
});

/** Builder preview: scans up to 1,000 most recent live contacts (exact when the business has no more). */
export const preview = query({
  args: { businessId: v.id("businesses"), rules: segmentRules },
  handler: async (ctx, { businessId, rules }) => {
    await requirePermission(ctx, businessId, "contacts.view");
    requireValidRules(rules);
    const evaluate = await makeEvaluator(ctx, businessId, rules);
    const settings = await readMessagingSettings(ctx, businessId);
    // Only live contacts: soft-deleted rows must not use up the scan (CC-A-19).
    const live = await ctx.db.query("contacts")
      .withIndex("by_business_active_created", q => q.eq("businessId", businessId).eq("deletedAt", undefined))
      .order("desc").take(PREVIEW_SCAN);
    let matched = 0;
    const channel = { whatsapp: 0, smsOnly: 0 };
    let noConsent = 0;
    let optedOut = 0;
    const sample: ReturnType<typeof contactSummary>[] = [];
    for (const contact of live) {
      if (!(await evaluate(contact))) continue;
      matched++;
      if (sample.length < 5) sample.push(contactSummary(contact));
      if (contact.whatsapp === "yes") channel.whatsapp++;
      else if (contact.whatsapp === "no" && contact.sms !== "no") channel.smsOnly++;
      const status = contact.consent.status;
      const marketing = status === "granted" || (status === "service_only" && !settings.consent.marketingRequiresExplicitConsent);
      if (status === "do_not_message" || contact.optOut.whatsapp !== undefined || contact.optOut.sms !== undefined) optedOut++;
      else if (!marketing) noConsent++;
    }
    const total = (await readUsage(ctx, businessId, { period: false })).contactCount;
    const exact = live.length < PREVIEW_SCAN;
    const estimatedCount = exact || live.length === 0 ? matched : Math.round((matched / live.length) * Math.max(total, live.length));
    const warnings: string[] = [];
    if (noConsent > 0) warnings.push(`${noConsent} contact${noConsent === 1 ? "" : "s"} cannot receive marketing because consent is missing.`);
    if (channel.smsOnly > 0) warnings.push(`${channel.smsOnly} contact${channel.smsOnly === 1 ? " only has" : "s only have"} SMS, not WhatsApp.`);
    if (optedOut > 0) warnings.push("This segment includes opted-out contacts. They will be excluded automatically.");
    return { scanned: live.length, matched, estimatedCount, exact, channel, sample, warnings, summary: describeRules(rules, await labelsFor(ctx, businessId, rules)) };
  },
});

/** Options for rule values and capture-link fields: tags, active members, branches, custom fields, sent campaigns. */
export const ruleOptions = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    await requirePermission(ctx, businessId, "contacts.view");
    const [tags, members, branches, customFields, campaigns] = await Promise.all([
      ctx.db.query("tags").withIndex("by_business_name", q => q.eq("businessId", businessId)).take(500),
      ctx.db.query("businessMembers").withIndex("by_business", q => q.eq("businessId", businessId).eq("status", "active")).take(200),
      ctx.db.query("branches").withIndex("by_business", q => q.eq("businessId", businessId)).take(100),
      ctx.db.query("customFields").withIndex("by_business", q => q.eq("businessId", businessId)).take(200),
      ctx.db.query("campaigns").withIndex("by_business_created", q => q.eq("businessId", businessId)).order("desc").take(200),
    ]);
    return {
      tags: tags.map(tag => ({ _id: tag._id, name: tag.name })),
      members: members.map(member => ({ userId: member.userId, name: member.name })),
      branches: branches.filter(branch => branch.archivedAt === undefined).map(branch => ({ _id: branch._id, name: branch.name })),
      customFields: customFields.filter(field => field.archivedAt === undefined).map(field => ({ key: field.key, label: field.label, type: field.type, options: field.options })),
      campaigns: campaigns.filter(campaign => campaign.launchedAt !== undefined).slice(0, 100).map(campaign => ({ _id: campaign._id, name: campaign.name })),
    };
  },
});
