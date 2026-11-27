import { v } from "convex/values";
import { internalQuery, query } from "../_generated/server";
import { can, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { getSettings } from "../workspace/lib";
import { contactsTables } from "../schema/contacts";
import { lit } from "../schema/_shared";
import {
  activeCustomFields,
  defaultTag,
  importCapacity,
  requireReportAccess,
} from "./lib";

const businessId = v.id("businesses");
const { status, counts, mapping } = contactsTables.imports.validator.fields;

export const get = query({
  args: { businessId, importId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      id: v.id("imports"),
      fileName: v.string(),
      headers: v.array(v.string()),
      mapping,
      dateFormat: lit("iso", "dmy", "mdy"),
      status,
      counts,
      error: v.optional(v.string()),
      processed: v.number(),
      newContacts: v.number(),
      remaining: v.union(v.number(), v.null()),
      campaignList: v.boolean(),
      segmentId: v.optional(v.id("segments")),
      canContinue: v.boolean(),
      canDownload: v.boolean(),
      sampleRows: v.array(v.array(v.string())),
      defaultTag: v.string(),
    }),
  ),
  handler: async (ctx, args) => {
    const { user, member, business } = await requirePermission(
      ctx,
      args.businessId,
      "contacts.edit",
    );
    const id = ctx.db.normalizeId("imports", args.importId);
    const job = id ? await ctx.db.get(id) : null;
    if (!job || job.businessId !== args.businessId) return null;
    const canContinue = user._id === job.createdBy;
    const sampleRows =
      canContinue &&
      (job.status === "mapping" ||
        job.status === "ready" ||
        job.status === "analyzing")
        ? await ctx.db
            .query("importRows")
            .withIndex("by_import_row", (q) => q.eq("importId", job._id))
            .take(5)
        : [];
    const capacity = await importCapacity(ctx, business);
    return {
      id: job._id,
      fileName: job.fileName,
      headers: job.headers,
      mapping: job.mapping,
      dateFormat: job.dateFormat ?? ("iso" as const),
      status: job.status,
      counts: job.counts,
      error: job.error,
      processed: job.processed ?? 0,
      newContacts: job.newContacts ?? 0,
      remaining: capacity.remaining,
      campaignList: !!job.campaignList,
      segmentId: job.segmentId,
      canContinue,
      canDownload: canContinue || can(member.role, "contacts.export"),
      sampleRows: sampleRows.map((row) =>
        row.cells.map((cell) => cell.slice(0, 150)),
      ),
      defaultTag: defaultTag(job.createdAt, business.timezone),
    };
  },
});

export const configuration = query({
  args: { businessId },
  returns: v.object({
    requireConsent: v.boolean(),
    tags: v.array(v.object({ value: v.id("tags"), label: v.string() })),
    customFields: v.array(v.object({ key: v.string(), label: v.string() })),
  }),
  handler: async (ctx, { businessId }) => {
    const { business } = await requirePermission(
      ctx,
      businessId,
      "contacts.edit",
    );
    const [{ custom }, settings, tags] = await Promise.all([
      importCapacity(ctx, business),
      getSettings(ctx, businessId),
      ctx.db
        .query("tags")
        .withIndex("by_business_name", (q) => q.eq("businessId", businessId))
        .collect(),
    ]);
    return {
      requireConsent: settings.consent.importRequiresConsent,
      tags: tags.map((tag) => ({ value: tag._id, label: tag.name })),
      customFields: custom
        ? (await activeCustomFields(ctx, businessId)).map((field) => ({
            key: field.key,
            label: field.label,
          }))
        : [],
    };
  },
});

export const recent = query({
  args: { businessId },
  returns: v.array(
    v.object({
      id: v.id("imports"),
      fileName: v.string(),
      status,
      createdAt: v.number(),
    }),
  ),
  handler: async (ctx, { businessId }) => {
    await requirePermission(ctx, businessId, "contacts.edit");
    const jobs = await ctx.db
      .query("imports")
      .withIndex("by_business", (q) => q.eq("businessId", businessId))
      .order("desc")
      .take(12);
    return jobs.map((job) => ({
      id: job._id,
      fileName: job.fileName,
      status: job.status,
      createdAt: job.createdAt,
    }));
  },
});

export const errorPage = internalQuery({
  args: { businessId, importId: v.id("imports"), offset: v.number() },
  handler: async (ctx, args) => {
    const { job } = await requireReportAccess(
      ctx,
      args.businessId,
      args.importId,
    );
    if (job.status !== "completed" && job.status !== "failed")
      fail("CONFLICT", "Wait for the import to finish.");
    const page = await ctx.db
      .query("importRows")
      .withIndex("by_import_row", (q) =>
        q.eq("importId", job._id).gte("rowIndex", args.offset),
      )
      .take(200);
    const offset = args.offset + page.length;
    return {
      headers: job.headers,
      offset,
      done: offset >= job.counts.total || !page.length,
      rows: page.flatMap((row) =>
        row.reason
          ? [{ cells: row.cells, rowIndex: row.rowIndex, reason: row.reason }]
          : [],
      ),
    };
  },
});
