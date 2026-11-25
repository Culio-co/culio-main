import { v } from "convex/values";
import { api, internal } from "../_generated/api";
import { mutation } from "../_generated/server";
import { requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { requireWithinLimit } from "../plans/lib";
import { consentStatus, lit } from "../schema/_shared";
import { getSettings } from "../workspace/lib";
import { MAX_FILE_BYTES, validateMapping } from "./fields";
import {
  activeCustomFields,
  defaultTag,
  emptyCounts,
  ensureTag,
  getImport,
  importCapacity,
} from "./lib";

const businessId = v.id("businesses");
const ids = { businessId, importId: v.id("imports") };
const mapping = v.array(v.object({ column: v.number(), field: v.string() }));
const strategy = lit("skip", "update", "overwrite");

export const generateUploadUrl = mutation({
  args: { businessId, size: v.number(), sha256: v.string() },
  returns: v.object({ url: v.string(), grantId: v.id("contactImportUploads") }),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(
      ctx,
      args.businessId,
      "contacts.edit",
    );
    if (
      !Number.isInteger(args.size) ||
      args.size < 1 ||
      args.size > MAX_FILE_BYTES
    )
      fail("VALIDATION", "Choose a CSV file no larger than 10 MB.");
    if (!/^[A-Za-z0-9+/]{43}=$/.test(args.sha256))
      fail("VALIDATION", "Invalid file checksum.");
    const expiresAt = Date.now() + 30 * 60_000;
    const grantId = await ctx.db.insert("contactImportUploads", {
      ...args,
      createdBy: user._id,
      expiresAt,
    });
    await ctx.scheduler.runAt(
      expiresAt,
      internal.imports.internal.expireUpload,
      { grantId },
    );
    return { url: await ctx.storage.generateUploadUrl(), grantId };
  },
});

export const create = mutation({
  args: {
    businessId,
    grantId: v.id("contactImportUploads"),
    fileStorageId: v.id("_storage"),
    fileName: v.string(),
    campaignList: v.optional(v.boolean()),
  },
  returns: v.id("imports"),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(
      ctx,
      args.businessId,
      "contacts.edit",
    );
    if (args.campaignList)
      await requirePermission(ctx, args.businessId, "campaigns.manage");
    const grant = await ctx.db.get(args.grantId);
    if (
      !grant ||
      grant.businessId !== args.businessId ||
      grant.createdBy !== user._id ||
      grant.expiresAt <= Date.now()
    )
      fail("NOT_FOUND", "This upload has expired. Select the file again.");
    const fileName = args.fileName.trim().slice(0, 180);
    if (!/\.csv$/i.test(fileName)) fail("VALIDATION", "Select a CSV file.");
    const file = await ctx.db.system.get(args.fileStorageId);
    if (
      !file ||
      file._creationTime < grant._creationTime ||
      file.size !== grant.size ||
      file.sha256 !== grant.sha256
    )
      fail(
        "VALIDATION",
        "The uploaded file could not be verified. Select the file again.",
      );
    if (
      await ctx.db
        .query("imports")
        .withIndex("by_file", (q) => q.eq("fileStorageId", args.fileStorageId))
        .first()
    )
      fail("CONFLICT", "This file upload is already in use.");
    const importId = await ctx.db.insert("imports", {
      businessId: args.businessId,
      createdBy: user._id,
      fileName,
      fileStorageId: args.fileStorageId,
      status: "uploaded",
      headers: [],
      mapping: [],
      tagIds: [],
      duplicateStrategy: "skip",
      counts: emptyCounts,
      createdAt: Date.now(),
      campaignList: args.campaignList,
    });
    await ctx.db.delete(args.grantId);
    await ctx.scheduler.runAfter(0, internal.imports.actions.parse, {
      importId,
    });
    return importId;
  },
});

export const analyze = mutation({
  args: { ...ids, mapping, dateFormat: lit("iso", "dmy", "mdy") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user, business } = await requirePermission(
      ctx,
      args.businessId,
      "contacts.edit",
    );
    const job = await getImport(ctx, args.businessId, args.importId);
    if (job.createdBy !== user._id)
      fail(
        "FORBIDDEN",
        "Only the person who uploaded the file can change its mapping.",
      );
    if (job.status !== "mapping" && job.status !== "ready")
      fail("CONFLICT", "Wait for the current import step to finish.");
    const customFields = (await importCapacity(ctx, business)).custom
      ? await activeCustomFields(ctx, args.businessId)
      : [];
    validateMapping(args.mapping, job.headers, customFields);
    await ctx.db.patch(job._id, {
      status: "analyzing",
      mapping: args.mapping,
      dateFormat: args.dateFormat,
      processed: 0,
      counts: { ...emptyCounts, total: job.counts.total },
      newContacts: 0,
    });
    await ctx.scheduler.runAfter(0, internal.imports.internal.runBatch, {
      importId: job._id,
      phase: "analyzing",
      offset: 0,
    });
    return null;
  },
});

export const start = mutation({
  args: {
    ...ids,
    duplicateStrategy: strategy,
    consentChoice: consentStatus,
    tagIds: v.array(v.id("tags")),
    newTagNames: v.array(v.string()),
    useDefaultTag: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user, business } = await requirePermission(
      ctx,
      args.businessId,
      "contacts.edit",
    );
    const job = await getImport(ctx, args.businessId, args.importId);
    if (job.createdBy !== user._id)
      fail(
        "FORBIDDEN",
        "Only the person who uploaded the file can start this import.",
      );
    if (job.status !== "ready")
      fail("CONFLICT", "Review the analyzed rows before starting the import.");
    const settings = await getSettings(ctx, args.businessId);
    if (
      settings.consent.importRequiresConsent &&
      args.consentChoice === "unknown"
    )
      fail(
        "VALIDATION",
        "This workspace requires a consent choice for imported contacts.",
      );
    const { count, custom } = await importCapacity(ctx, business);
    validateMapping(
      job.mapping,
      job.headers,
      custom ? await activeCustomFields(ctx, args.businessId) : [],
    );
    await requireWithinLimit(
      ctx,
      business,
      "contacts",
      count + (job.newContacts ?? 0),
    );

    const tagIds = new Set(args.tagIds);
    const tagNames = new Set(
      args.newTagNames.map((name) => name.trim()).filter(Boolean),
    );
    if (args.useDefaultTag)
      tagNames.add(defaultTag(job.createdAt, business.timezone));
    if (
      tagIds.size + tagNames.size > 20 ||
      [...tagNames].some((name) => name.length > 64)
    )
      fail(
        "VALIDATION",
        "Choose up to 20 tags with names of 64 characters or fewer.",
      );
    for (const id of tagIds) {
      if ((await ctx.db.get(id))?.businessId !== args.businessId)
        fail("NOT_FOUND", "An import tag is no longer available.");
    }
    for (const name of tagNames)
      tagIds.add(await ensureTag(ctx, job.businessId, name));
    const segmentId: typeof job.segmentId = job.campaignList
      ? await ctx.runMutation(api.segments.mutations.create, {
          businessId: job.businessId,
          type: "static",
          name:
            job.fileName.replace(/\.csv$/i, "").slice(0, 70) ||
            "Imported contacts",
        })
      : undefined;
    await ctx.db.patch(job._id, {
      status: "importing",
      processed: 0,
      duplicateStrategy: args.duplicateStrategy,
      tagIds: [...tagIds],
      consentChoice: args.consentChoice,
      segmentId,
      counts: {
        ...job.counts,
        noConsent: args.consentChoice === "unknown" ? job.counts.noConsent : 0,
      },
    });
    await ctx.scheduler.runAfter(0, internal.imports.internal.runBatch, {
      importId: job._id,
      phase: "importing",
      offset: 0,
    });
    return null;
  },
});
