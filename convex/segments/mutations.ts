import { v } from "convex/values";
import { recordSegmentSize } from "../analytics/snapshots";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, type MutationCtx } from "../_generated/server";
import { requireSegmentRuleAllowance } from "../core/hooks";
import { requireContact } from "../core/contacts";
import { audit, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { lit } from "../schema/_shared";
import { segmentRules } from "../schema/segments";
import { requireValidRules } from "./lib";
import { ruleCount, type Rules } from "./rules";
import { scheduleRecount } from "./internal";

// Spec §7.4 `[campaigns.manage]`.

export const MAX_MEMBER_BATCH = 200;
const EMPTY_RULES: Rules = { match: "all", include: [], exclude: [] };

async function requireSegment(ctx: MutationCtx, businessId: Id<"businesses">, segmentId: Id<"segments">) {
  const segment = await ctx.db.get(segmentId);
  if (!segment || segment.businessId !== businessId) fail("NOT_FOUND", "This segment no longer exists.");
  return segment;
}

function cleanName(name: string) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 80) fail("VALIDATION", "Give the segment a name of up to 80 characters.", { field: "name" });
  return trimmed;
}

async function checkRules(ctx: MutationCtx, business: Doc<"businesses">, rules: Rules) {
  requireValidRules(rules);
  await requireSegmentRuleAllowance(ctx, business, ruleCount(rules));
}

async function addMembers(ctx: MutationCtx, segment: Doc<"segments">, contactIds: Id<"contacts">[]) {
  const unique = [...new Set(contactIds)];
  if (unique.length > MAX_MEMBER_BATCH) fail("VALIDATION", `Add at most ${MAX_MEMBER_BATCH} contacts at a time.`, { field: "contactIds" });
  let added = 0;
  for (const contactId of unique) {
    await requireContact(ctx, contactId, segment.businessId);
    const existing = await ctx.db.query("segmentMembers").withIndex("by_segment_contact", q => q.eq("segmentId", segment._id).eq("contactId", contactId)).first();
    if (existing) continue;
    await ctx.db.insert("segmentMembers", { businessId: segment.businessId, segmentId: segment._id, contactId });
    added++;
  }
  return added;
}

export const create = mutation({
  args: {
    businessId: v.id("businesses"), name: v.string(), description: v.optional(v.string()), type: lit("dynamic", "static"),
    rules: v.optional(segmentRules), contactIds: v.optional(v.array(v.id("contacts"))),
  },
  returns: v.id("segments"),
  handler: async (ctx, args) => {
    const { user, business } = await requirePermission(ctx, args.businessId, "campaigns.manage");
    const rules = args.type === "dynamic" ? args.rules ?? EMPTY_RULES : EMPTY_RULES;
    if (args.type === "dynamic") await checkRules(ctx, business, rules);
    const now = Date.now();
    const segmentId = await ctx.db.insert("segments", {
      businessId: args.businessId, name: cleanName(args.name), description: args.description?.trim() || undefined, type: args.type, rules,
      contactCount: 0, countStatus: args.type === "static" ? "fresh" : "stale", createdBy: user._id, createdAt: now, updatedAt: now,
    });
    const segment = (await ctx.db.get(segmentId))!;
    if (args.type === "static") {
      const added = await addMembers(ctx, segment, args.contactIds ?? []);
      await ctx.db.patch(segmentId, { contactCount: added, countUpdatedAt: now });
      await recordSegmentSize(ctx, business._id, segmentId, added, now);
    } else await scheduleRecount(ctx, segmentId);
    return segmentId;
  },
});

/** Rule edits mark a dynamic segment stale and start a recount. */
export const update = mutation({
  args: {
    businessId: v.id("businesses"), segmentId: v.id("segments"), name: v.optional(v.string()),
    description: v.optional(v.string()), rules: v.optional(segmentRules),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { business } = await requirePermission(ctx, args.businessId, "campaigns.manage");
    const segment = await requireSegment(ctx, args.businessId, args.segmentId);
    if (segment.archivedAt !== undefined) fail("CONFLICT", "Archived segments can't be edited. Duplicate it instead.");
    if (args.rules && segment.type === "static") fail("VALIDATION", "Static segments have members, not rules.", { field: "rules" });
    if (args.rules) await checkRules(ctx, business, args.rules);
    await ctx.db.patch(segment._id, {
      ...(args.name !== undefined ? { name: cleanName(args.name) } : {}),
      ...(args.description !== undefined ? { description: args.description.trim() || undefined } : {}),
      ...(args.rules ? { rules: args.rules, countStatus: "stale" as const } : {}),
      updatedAt: Math.max(Date.now(), segment.updatedAt + 1),
    });
    if (args.rules) await scheduleRecount(ctx, segment._id);
    return null;
  },
});

export const archive = mutation({
  args: { businessId: v.id("businesses"), segmentId: v.id("segments") },
  returns: v.null(),
  handler: async (ctx, { businessId, segmentId }) => {
    const { user } = await requirePermission(ctx, businessId, "campaigns.manage");
    const segment = await requireSegment(ctx, businessId, segmentId);
    await ctx.db.patch(segmentId, { archivedAt: Date.now(), updatedAt: Date.now() });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "segment.archived", entityType: "segment", entityId: segmentId, summary: `Archived segment “${segment.name}”.` });
    return null;
  },
});

export const duplicate = mutation({
  args: { businessId: v.id("businesses"), segmentId: v.id("segments") },
  returns: v.id("segments"),
  handler: async (ctx, { businessId, segmentId }) => {
    const { user, business } = await requirePermission(ctx, businessId, "campaigns.manage");
    const segment = await requireSegment(ctx, businessId, segmentId);
    if (segment.type === "dynamic") await checkRules(ctx, business, segment.rules);
    const now = Date.now();
    const copyId = await ctx.db.insert("segments", {
      businessId, name: `Copy of ${segment.name}`.slice(0, 80), description: segment.description, type: segment.type, rules: segment.rules,
      contactCount: 0, countStatus: "stale", createdBy: user._id, createdAt: now, updatedAt: now,
    });
    if (segment.type === "static") {
      const members = await ctx.db.query("segmentMembers").withIndex("by_segment", q => q.eq("segmentId", segmentId)).take(MAX_MEMBER_BATCH + 1);
      if (members.length > MAX_MEMBER_BATCH) fail("VALIDATION", `Static segments with more than ${MAX_MEMBER_BATCH} contacts can't be duplicated yet.`);
      const copy = (await ctx.db.get(copyId))!;
      const added = await addMembers(ctx, copy, members.map(member => member.contactId));
      await ctx.db.patch(copyId, { contactCount: added, countStatus: "fresh", countUpdatedAt: now });
      await recordSegmentSize(ctx, businessId, copyId, added, now);
    } else await scheduleRecount(ctx, copyId);
    return copyId;
  },
});

/** Remove static memberships and update segment counts in the contact deletion transaction. */
export async function clearContactMemberships(ctx: MutationCtx, businessId: Id<"businesses">, contactId: Id<"contacts">) {
  const links = await ctx.db.query("segmentMembers").withIndex("by_contact", q => q.eq("contactId", contactId)).collect();
  for (const link of links) {
    const segment = await ctx.db.get(link.segmentId);
    if (!segment || segment.businessId !== businessId || link.businessId !== businessId) continue;
    await ctx.db.delete(link._id);
    await ctx.db.patch(segment._id, { contactCount: Math.max(0, segment.contactCount - 1), countUpdatedAt: Date.now() });
  }
}

/** Trusted mutation helper. The caller checks campaigns.manage for the workspace. */
export async function addContactBatch(ctx: MutationCtx, businessId: Id<"businesses">, segmentId: Id<"segments">, contactIds: Id<"contacts">[]) {
  const segment = await requireSegment(ctx, businessId, segmentId);
  if (segment.type !== "static" || segment.archivedAt !== undefined) fail("CONFLICT", "Contacts can only be added to active static segments.");
  const added = await addMembers(ctx, segment, contactIds);
  const size = segment.contactCount + added;
  const at = Date.now();
  await ctx.db.patch(segmentId, { contactCount: size, countUpdatedAt: at });
  await recordSegmentSize(ctx, businessId, segmentId, size, at);
  return added;
}

export const addContacts = mutation({
  args: { businessId: v.id("businesses"), segmentId: v.id("segments"), contactIds: v.array(v.id("contacts")) },
  returns: v.number(),
  handler: async (ctx, { businessId, segmentId, contactIds }) => {
    await requirePermission(ctx, businessId, "campaigns.manage");
    return addContactBatch(ctx, businessId, segmentId, contactIds);
  },
});

export const removeContacts = mutation({
  args: { businessId: v.id("businesses"), segmentId: v.id("segments"), contactIds: v.array(v.id("contacts")) },
  returns: v.number(),
  handler: async (ctx, { businessId, segmentId, contactIds }) => {
    await requirePermission(ctx, businessId, "campaigns.manage");
    const segment = await requireSegment(ctx, businessId, segmentId);
    if (segment.type !== "static") fail("CONFLICT", "Contacts can only be removed from static segments.");
    const unique = [...new Set(contactIds)];
    if (unique.length > MAX_MEMBER_BATCH) fail("VALIDATION", `Remove at most ${MAX_MEMBER_BATCH} contacts at a time.`, { field: "contactIds" });
    let removed = 0;
    for (const contactId of unique) {
      const row = await ctx.db.query("segmentMembers").withIndex("by_segment_contact", q => q.eq("segmentId", segmentId).eq("contactId", contactId)).first();
      if (!row) continue;
      await ctx.db.delete(row._id);
      removed++;
    }
    const size = Math.max(0, segment.contactCount - removed);
    const at = Date.now();
    await ctx.db.patch(segmentId, { contactCount: size, countUpdatedAt: at });
    await recordSegmentSize(ctx, businessId, segmentId, size, at);
    return removed;
  },
});

export const recount = mutation({
  args: { businessId: v.id("businesses"), segmentId: v.id("segments") },
  returns: v.null(),
  handler: async (ctx, { businessId, segmentId }) => {
    await requirePermission(ctx, businessId, "campaigns.manage");
    await requireSegment(ctx, businessId, segmentId);
    await scheduleRecount(ctx, segmentId);
    return null;
  },
});
