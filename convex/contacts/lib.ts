import { v, type Infer } from "convex/values";
import {
  docValidator,
  paginationResultValidator,
  type PaginationOptions,
} from "convex/server";
import type { QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import {
  consentStatus,
  fieldValue,
  leadSource,
  lifecycleStage,
  lit,
} from "../schema/_shared";
import { contactsTables } from "../schema/contacts";
import { makeEvaluator } from "../segments/lib";
import { requireFeature } from "../plans/lib";
import { fail } from "../lib/errors";

export const businessId = v.id("businesses");
export const contactId = v.id("contacts");
const row = docValidator("contacts", contactsTables.contacts);
const availability = lit("yes", "no", "unknown");
export const filters = v.object({
  search: v.optional(v.string()),
  tagIds: v.optional(v.array(v.id("tags"))),
  segmentId: v.optional(v.id("segments")),
  consent: v.optional(consentStatus),
  from: v.optional(v.number()),
  to: v.optional(v.number()),
  preferredService: v.optional(v.string()),
  source: v.optional(leadSource),
  whatsapp: v.optional(availability),
  sms: v.optional(availability),
  lifecycleStage: v.optional(lifecycleStage),
  ownerUserId: v.optional(v.union(v.string(), v.null())),
  customFields: v.optional(v.record(v.string(), fieldValue)),
});
export type Filters = Infer<typeof filters>;
export const selection = v.union(
  v.object({ ids: v.array(contactId) }),
  v.object({ filters }),
);
export const pageResult = paginationResultValidator(row);

export async function contactPage(
  ctx: QueryCtx,
  business: Doc<"businesses">,
  f: Filters,
  opts: PaginationOptions,
) {
  const id = business._id;
  if (f.customFields) await requireFeature(ctx, business, "custom_fields");
  if (opts.numItems < 1 || opts.numItems > 200)
    fail("VALIDATION", "Request between 1 and 200 contacts.");
  const segment = f.segmentId ? await ctx.db.get(f.segmentId) : null;
  if (
    f.segmentId &&
    (!segment || segment.businessId !== id || segment.archivedAt !== undefined)
  )
    fail("NOT_FOUND", "Segment unavailable.");
  const evaluate =
    segment?.type === "dynamic"
      ? await makeEvaluator(ctx, id, segment.rules)
      : null;
  const contacts = ctx.db.query("contacts");
  async function source() {
    if (f.search?.trim())
      return contacts
        .withSearchIndex("search", (q) =>
          q.search("searchText", f.search!.trim()).eq("businessId", id),
        )
        .paginate(opts);
    if (f.tagIds?.length) {
      const tag = await ctx.db.get(f.tagIds[0]);
      if (!tag || tag.businessId !== id) fail("NOT_FOUND", "Tag unavailable.");
      const p = await ctx.db
        .query("contactTags")
        .withIndex("by_tag", (q) => q.eq("tagId", tag._id))
        .paginate(opts);
      return {
        ...p,
        page: await Promise.all(p.page.map((r) => ctx.db.get(r.contactId))),
      };
    }
    if (segment?.type === "static") {
      const p = await ctx.db
        .query("segmentMembers")
        .withIndex("by_segment", (q) => q.eq("segmentId", segment._id))
        .paginate(opts);
      return {
        ...p,
        page: await Promise.all(p.page.map((r) => ctx.db.get(r.contactId))),
      };
    }
    if (f.lifecycleStage)
      return contacts
        .withIndex("by_business_lifecycle", (q) =>
          q.eq("businessId", id).eq("lifecycleStage", f.lifecycleStage!),
        )
        .order("desc")
        .paginate(opts);
    if (f.ownerUserId !== undefined)
      return contacts
        .withIndex("by_business_owner", (q) =>
          q.eq("businessId", id).eq("ownerUserId", f.ownerUserId!),
        )
        .order("desc")
        .paginate(opts);
    if (f.source)
      return contacts
        .withIndex("by_business_source", (q) =>
          q.eq("businessId", id).eq("source", f.source!),
        )
        .order("desc")
        .paginate(opts);
    return contacts
      .withIndex("by_business_active_created", (q) => q.eq("businessId", id).eq("deletedAt", undefined))
      .order("desc")
      .paginate(opts);
  }
  const p = await source();
  const page: Doc<"contacts">[] = [];
  for (const c of p.page) {
    if (!c || c.businessId !== id || c.deletedAt !== undefined) continue;
    if (
      f.tagIds?.some((t) => !c.tagIds.includes(t)) ||
      (f.consent && c.consent.status !== f.consent) ||
      (f.from !== undefined && (c.lastInteractionAt ?? -Infinity) < f.from) ||
      (f.to !== undefined && (c.lastInteractionAt ?? Infinity) > f.to) ||
      (f.lifecycleStage && f.lifecycleStage !== c.lifecycleStage) ||
      (f.ownerUserId !== undefined && f.ownerUserId !== c.ownerUserId) ||
      (f.source && f.source !== c.source) ||
      (f.whatsapp && c.whatsapp !== f.whatsapp) ||
      (f.sms && c.sms !== f.sms) ||
      (f.preferredService && c.preferredService !== f.preferredService) ||
      Object.entries(f.customFields ?? {}).some(
        ([k, v]) => c.customFields[k] !== v,
      )
    )
      continue;
    if (evaluate && !(await evaluate(c))) continue;
    if (
      segment?.type === "static" &&
      (f.search?.trim() || f.tagIds?.length) &&
      !(await ctx.db
        .query("segmentMembers")
        .withIndex("by_segment_contact", (q) =>
          q.eq("segmentId", segment._id).eq("contactId", c._id),
        )
        .first())
    )
      continue;
    page.push(c);
  }
  return { ...p, page };
}
export async function requireTag(
  ctx: QueryCtx,
  id: Id<"businesses">,
  tagId: Id<"tags">,
) {
  const tag = await ctx.db.get(tagId);
  if (!tag || tag.businessId !== id) fail("NOT_FOUND", "Tag unavailable.");
  return tag;
}
