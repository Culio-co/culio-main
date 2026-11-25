import { v } from "convex/values";
import {
  docValidator,
  paginationResultValidator,
  paginationOptsValidator,
} from "convex/server";
import schema from "../schema";
import type { Doc } from "../_generated/dataModel";
import { lit } from "../schema/_shared";
import { query, internalQuery } from "../_generated/server";
import { requirePermission } from "../core/tenancy";
import { requireContact, contactDisplayName } from "../core/contacts";
import { evaluateContact } from "../segments/lib";
import { listActiveMembers } from "../workspace/lib";
import { businessId, contactId, filters, contactPage, pageResult } from "./lib";

export const countPage = internalQuery({
  args: { businessId, filters, cursor: v.union(v.string(), v.null()) },
  returns: v.object({ count: v.number(), cursor: v.string(), done: v.boolean() }),
  handler: async (ctx, args) => {
    const { business } = await requirePermission(ctx, args.businessId, "contacts.view");
    const page = await contactPage(ctx, business, args.filters, { cursor: args.cursor, numItems: 200 });
    return { count: page.page.length, cursor: page.continueCursor, done: page.isDone };
  },
});

export const list = query({
  args: {
    businessId,
    filters: v.optional(filters),
    paginationOpts: paginationOptsValidator,
  },
  returns: pageResult,
  handler: async (ctx, args) => {
    const { business } = await requirePermission(
      ctx,
      args.businessId,
      "contacts.view",
    );
    return contactPage(ctx, business, args.filters ?? {}, args.paginationOpts);
  },
});
export const listForPicker = query({
  args: {
    businessId,
    search: v.optional(v.string()),
    paginationOpts: paginationOptsValidator,
  },
  returns: paginationResultValidator(
    v.object({ value: contactId, label: v.string() }),
  ),
  handler: async (ctx, args) => {
    const { business } = await requirePermission(
      ctx,
      args.businessId,
      "contacts.view",
    );
    const result = await contactPage(
      ctx,
      business,
      { search: args.search },
      args.paginationOpts,
    );
    return {
      ...result,
      page: result.page.map((contact) => ({
        value: contact._id,
        label: contactDisplayName(contact),
      })),
    };
  },
});
export const timeline = query({
  args: { businessId, contactId, paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(
    docValidator("events", schema.tables.events),
  ),
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.businessId, "contacts.view");
    await requireContact(ctx, args.contactId, args.businessId);
    return ctx.db
      .query("events")
      .withIndex("by_contact_time", (q) => q.eq("contactId", args.contactId))
      .order("desc")
      .paginate(args.paginationOpts);
  },
});
export const filterOptions = query({
  args: { businessId },
  returns: v.object({
    tags: v.array(docValidator("tags", schema.tables.tags)),
    segments: v.array(
      v.object({
        id: v.id("segments"),
        name: v.string(),
        type: lit("static", "dynamic"),
      }),
    ),
    members: v.array(v.object({ userId: v.string(), name: v.string() })),
    customFields: v.array(
      docValidator("customFields", schema.tables.customFields),
    ),
  }),
  handler: async (ctx, { businessId }) => {
    await requirePermission(ctx, businessId, "contacts.view");
    const [tags, segments, members, customFields] = await Promise.all([
      ctx.db
        .query("tags")
        .withIndex("by_business_name", (q) => q.eq("businessId", businessId))
        .collect(),
      ctx.db
        .query("segments")
        .withIndex("by_business", (q) => q.eq("businessId", businessId))
        .collect(),
      listActiveMembers(ctx, businessId),
      ctx.db
        .query("customFields")
        .withIndex("by_business", (q) => q.eq("businessId", businessId))
        .collect(),
    ]);
    return {
      tags,
      segments: segments
        .filter((s) => !s.archivedAt)
        .map((s) => ({ id: s._id, name: s.name, type: s.type })),
      members: members.map((m) => ({ userId: m.userId, name: m.name })),
      customFields: customFields.filter((f) => !f.archivedAt),
    };
  },
});
export const get = query({
  args: { businessId, contactId },
  returns: v.object({
    contact: docValidator("contacts", schema.tables.contacts),
    tags: v.array(docValidator("tags", schema.tables.tags)),
    segments: v.array(v.object({ id: v.id("segments"), name: v.string() })),
    tasks: v.array(docValidator("tasks", schema.tables.tasks)),
    conversationId: v.union(v.null(), v.id("conversations")),
    notes: v.array(docValidator("contactNotes", schema.tables.contactNotes)),
    consentHistory: v.array(
      docValidator("consentEvents", schema.tables.consentEvents),
    ),
    campaignHistory: v.array(
      docValidator("campaignRecipients", schema.tables.campaignRecipients),
    ),
    automationHistory: v.array(
      docValidator("automationRuns", schema.tables.automationRuns),
    ),
  }),
  handler: async (ctx, { businessId, contactId }) => {
    await requirePermission(ctx, businessId, "contacts.view");
    const contact = await requireContact(ctx, contactId, businessId);
    const segments = await ctx.db
      .query("segments")
      .withIndex("by_business", (q) => q.eq("businessId", businessId))
      .collect();
    const matches = [];
    for (const s of segments) {
      if (s.archivedAt !== undefined) continue;
      const match =
        s.type === "static"
          ? await ctx.db
              .query("segmentMembers")
              .withIndex("by_segment_contact", (q) =>
                q.eq("segmentId", s._id).eq("contactId", contactId),
              )
              .first()
          : await evaluateContact(ctx, contact, s.rules);
      if (match) matches.push({ id: s._id, name: s.name });
    }
    const [
      tags,
      tasks,
      thread,
      notes,
      consentHistory,
      campaignHistory,
      automationHistory,
    ] = await Promise.all([
      Promise.all(contact.tagIds.map((id) => ctx.db.get(id))),
      ctx.db
        .query("tasks")
        .withIndex("by_contact", (q) => q.eq("contactId", contactId))
        .filter((q) => q.eq(q.field("status"), "open"))
        .collect(),
      ctx.db
        .query("conversations")
        .withIndex("by_business_contact", (q) =>
          q.eq("businessId", businessId).eq("contactId", contactId),
        )
        .first(),
      ctx.db
        .query("contactNotes")
        .withIndex("by_contact", (q) => q.eq("contactId", contactId))
        .order("desc")
        .take(50),
      ctx.db
        .query("consentEvents")
        .withIndex("by_contact", (q) => q.eq("contactId", contactId))
        .order("desc")
        .take(50),
      ctx.db
        .query("campaignRecipients")
        .withIndex("by_contact", (q) => q.eq("contactId", contactId))
        .order("desc")
        .take(50),
      ctx.db
        .query("automationRuns")
        .withIndex("by_contact_status", (q) => q.eq("contactId", contactId))
        .order("desc")
        .take(50),
    ]);
    return {
      contact,
      tags: tags.filter((t): t is Doc<"tags"> => t?.businessId === businessId),
      segments: matches,
      tasks,
      conversationId: thread?._id ?? null,
      notes,
      consentHistory,
      campaignHistory,
      automationHistory,
    };
  },
});
