import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalAction, internalMutation, type MutationCtx } from "../_generated/server";
import {
  optOutContact,
  patchContact,
  setConsent,
  setTags,
  upsertContactByPhone,
} from "../core/contacts";
import { recordEvent } from "../core/events";
import { audit, can, findActiveMember, type Actor } from "../core/tenancy";
import { fail, isAppError } from "../lib/errors";
import { normalizePhone } from "../lib/phone";
import { notify } from "../notifications/lib";
import { lit } from "../schema/_shared";
import { addContactBatch } from "../segments/mutations";
import {
  mappedContact,
  rowValues,
  suggestMapping,
  validateMapping,
} from "./fields";
import {
  activeCustomFields,
  ensureTag,
  importCapacity,
  lookupPhone,
  requireReportAccess,
} from "./lib";

const importId = v.id("imports");
const phase = lit("analyzing", "importing");
const batchArgs = { importId, phase, offset: v.number() };
type Job = Doc<"imports">;
type Row = Doc<"importRows">;
type Counts = Job["counts"];
type Business = Doc<"businesses">;

async function permitted(ctx: MutationCtx, job: Job) {
  const member = await findActiveMember(ctx, job.businessId, job.createdBy);
  if (
    !member ||
    !can(member.role, "contacts.edit") ||
    (job.campaignList && !can(member.role, "campaigns.manage"))
  )
    fail(
      "FORBIDDEN",
      "The person who started this import no longer has permission.",
    );
}

export const publishErrors = internalMutation({
  args: {
    businessId: v.id("businesses"),
    importId,
    file: v.id("_storage"),
    count: v.number(),
  },
  returns: v.string(),
  handler: async (ctx, args) => {
    const { job, user } = await requireReportAccess(
      ctx,
      args.businessId,
      args.importId,
    );
    const url = await ctx.storage.getUrl(args.file);
    if (!url) fail("NOT_FOUND", "The error report is unavailable.");
    await ctx.scheduler.runAfter(
      5 * 60_000,
      internal.contacts.exportData.expire,
      { file: args.file },
    );
    await audit(ctx, {
      businessId: args.businessId,
      actorType: "user",
      actorUserId: user._id,
      action: "import.errors_exported",
      entityType: "import",
      entityId: job._id,
      summary: `Downloaded ${args.count} rows from an import error report.`,
    });
    return url;
  },
});

export const expireUpload = internalMutation({
  args: { grantId: v.id("contactImportUploads") },
  handler: async (ctx, { grantId }) => {
    if (await ctx.db.get(grantId)) await ctx.db.delete(grantId);
  },
});

export const beginParse = internalMutation({
  args: { importId },
  returns: v.union(v.id("_storage"), v.null()),
  handler: async (ctx, { importId }) => {
    const job = await ctx.db.get(importId);
    if (!job || job.status !== "uploaded") return null;
    await permitted(ctx, job);
    await ctx.db.patch(importId, { status: "parsing" });
    return job.fileStorageId;
  },
});

export const appendRows = internalMutation({
  args: {
    importId,
    headers: v.optional(v.array(v.string())),
    offset: v.number(),
    rows: v.array(
      v.object({
        cells: v.array(v.string()),
        parseError: v.optional(v.string()),
      }),
    ),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.importId);
    if (!job || job.status !== "parsing" || job.counts.total !== args.offset)
      fail("CONFLICT", "This upload is no longer being parsed.");
    await permitted(ctx, job);
    for (const [index, row] of args.rows.entries()) {
      await ctx.db.insert("importRows", {
        importId: args.importId,
        rowIndex: args.offset + index,
        ...row,
        status: "pending",
      });
    }
    await ctx.db.patch(job._id, {
      ...(args.headers
        ? { headers: args.headers, mapping: suggestMapping(args.headers) }
        : {}),
      counts: { ...job.counts, total: args.offset + args.rows.length },
    });
    return null;
  },
});

export const finishParse = internalMutation({
  args: { importId },
  returns: v.null(),
  handler: async (ctx, { importId }) => {
    const job = await ctx.db.get(importId);
    if (job?.status !== "parsing") return null;
    await ctx.db.patch(importId, { status: "mapping" });
    await ctx.storage.delete(job.fileStorageId);
    return null;
  },
});

export const markFailed = internalMutation({
  args: {
    importId,
    error: v.string(),
    phase: lit("uploaded", "parsing", "analyzing", "importing"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.importId);
    if (!job || job.status !== args.phase) return null;
    await ctx.db.patch(job._id, {
      status: "failed",
      error: args.error,
      completedAt: Date.now(),
    });
    if (args.phase === "uploaded" || args.phase === "parsing")
      await ctx.storage.delete(job.fileStorageId);
    if (args.phase === "importing") {
      await notify(ctx, {
        businessId: job.businessId,
        type: "import_completed",
        to: { userIds: [job.createdBy] },
        title: "Contact import stopped",
        body: args.error,
        severity: "warning",
        href: "/dashboard/contacts/import?import=" + job._id,
      });
    }
    return null;
  },
});

function reviewRow(
  job: Job,
  row: Row,
  business: Business,
  custom: Awaited<ReturnType<typeof activeCustomFields>>,
) {
  const values = rowValues(row.cells, job.mapping);
  const phone = normalizePhone(values.phone ?? "", business.country)?.phone;
  if (row.parseError || !phone)
    return {
      phone,
      reason: row.parseError ?? "Phone number is missing or invalid.",
    };
  try {
    return {
      phone,
      data: mappedContact(
        values,
        job.dateFormat ?? "iso",
        business.timezone,
        custom,
      ),
    };
  } catch (error) {
    if (!isAppError(error, "VALIDATION")) throw error;
    return { phone, reason: error.data.message };
  }
}

async function analyzeRows(
  ctx: MutationCtx,
  job: Job,
  business: Business,
  rows: Row[],
  custom: Awaited<ReturnType<typeof activeCustomFields>>,
) {
  const counts = { ...job.counts };
  let newContacts = job.newContacts ?? 0;
  for (const row of rows) {
    const { phone, reason } = reviewRow(job, row, business, custom);
    if (!phone || reason) {
      counts.invalid++;
      await ctx.db.patch(row._id, { phone, status: "invalid", reason });
      continue;
    }
    counts.valid++;
    const duplicate = await ctx.db
      .query("importRows")
      .withIndex("by_import_phone_row", (q) =>
        q
          .eq("importId", job._id)
          .eq("phone", phone)
          .lt("rowIndex", row.rowIndex),
      )
      .first();
    if (duplicate) {
      counts.duplicatesInFile++;
      await ctx.db.patch(row._id, {
        phone,
        status: "duplicate_in_file",
        reason: `Duplicate of data row ${duplicate.rowIndex + 1}.`,
      });
      continue;
    }
    const { contact, optedOut } = await lookupPhone(ctx, job.businessId, phone);
    if (optedOut) counts.optedOut++;
    else {
      if (contact) counts.duplicatesExisting++;
      else newContacts++;
      if (!contact || contact.consent.status === "unknown") counts.noConsent++;
    }
    await ctx.db.patch(row._id, {
      phone,
      status: optedOut ? "opted_out" : contact ? "duplicate_existing" : "valid",
      reason: optedOut ? "This number has already opted out." : undefined,
    });
  }
  return { counts, newContacts };
}

function updateDetails(
  contact: Doc<"contacts">,
  patch: NonNullable<ReturnType<typeof reviewRow>["data"]>["patch"],
  overwrite: boolean,
) {
  const chosen = Object.fromEntries(
    Object.entries(patch).filter(([key]) => {
      const value = contact[key as keyof typeof patch];
      return (
        key !== "customFields" &&
        (overwrite ||
          value == null ||
          value === "" ||
          (key === "whatsapp" && value === "unknown"))
      );
    }),
  );
  const customFields = Object.fromEntries(
    Object.entries(patch.customFields ?? {}).filter(
      ([key]) =>
        overwrite ||
        contact.customFields[key] == null ||
        contact.customFields[key] === "",
    ),
  );
  return Object.keys(customFields).length
    ? { ...chosen, customFields: { ...contact.customFields, ...customFields } }
    : chosen;
}

async function skip(
  ctx: MutationCtx,
  row: Row,
  counts: Counts,
  reason: string,
) {
  counts.skipped++;
  await ctx.db.patch(row._id, { status: "skipped", reason });
}

async function commitRows(
  ctx: MutationCtx,
  job: Job,
  business: Business,
  rows: Row[],
  custom: Awaited<ReturnType<typeof activeCustomFields>>,
  remaining: number | null,
) {
  const counts = { ...job.counts };
  const actor: Actor = { type: "import", userId: job.createdBy };
  const audience: Id<"contacts">[] = [];
  const tags = (
    await Promise.all(job.tagIds.map((id) => ctx.db.get(id)))
  ).flatMap((tag) => (tag?.businessId === job.businessId ? [tag._id] : []));
  for (const row of rows) {
    if (
      (row.status !== "valid" && row.status !== "duplicate_existing") ||
      !row.phone
    ) {
      counts.skipped++;
      continue;
    }
    const { contact, optedOut } = await lookupPhone(
      ctx,
      job.businessId,
      row.phone,
    );
    if (optedOut) {
      await skip(ctx, row, counts, "This number has already opted out.");
      continue;
    }
    if (contact && job.duplicateStrategy === "skip") {
      if (job.consentChoice !== "do_not_message") audience.push(contact._id);
      await skip(
        ctx,
        row,
        counts,
        "This phone number is already in the workspace.",
      );
      continue;
    }
    const { data, reason } = reviewRow(job, row, business, custom);
    if (!data) {
      await skip(ctx, row, counts, reason ?? "The row could not be imported.");
      continue;
    }
    if (!contact && remaining !== null && remaining < 1) {
      await skip(
        ctx,
        row,
        counts,
        "Your workspace has reached its plan contact limit.",
      );
      continue;
    }
    const { patch, consentSource } = data;
    let contactId: Id<"contacts">;
    if (contact) {
      contactId = contact._id;
      const changes = updateDetails(
        contact,
        patch,
        job.duplicateStrategy === "overwrite",
      );
      if (Object.keys(changes).length)
        await patchContact(ctx, contactId, changes, actor);
      counts.updated++;
    } else {
      const result = await upsertContactByPhone(ctx, {
        businessId: job.businessId,
        phone: row.phone,
        defaults: patch,
        source: "import",
        sourceDetail: job._id,
        actor,
      });
      contactId = result.contactId;
      if (remaining !== null) remaining--;
      counts.imported++;
    }
    if (job.consentChoice === "do_not_message") {
      await optOutContact(ctx, {
        contactId,
        channel: "all",
        reason: "import",
        source: consentSource,
        actor,
      });
    } else {
      if (
        job.consentChoice &&
        job.consentChoice !== "unknown" &&
        (!contact || contact.consent.status === "unknown")
      )
        await setConsent(ctx, {
          contactId,
          status: job.consentChoice,
          source: consentSource,
          actor,
        });
      audience.push(contactId);
    }
    const rowTags = await Promise.all(
      data.tags.map((name) => ensureTag(ctx, job.businessId, name)),
    );
    if (tags.length || rowTags.length)
      await setTags(ctx, {
        businessId: job.businessId,
        contactIds: [contactId],
        add: [...tags, ...rowTags],
        actor,
      });
    await ctx.db.patch(row._id, {
      status: contact ? "updated" : "imported",
      reason: undefined,
    });
  }
  if (job.segmentId && audience.length)
    await addContactBatch(ctx, job.businessId, job.segmentId, audience);
  return counts;
}

export const applyBatch = internalMutation({
  args: batchArgs,
  returns: v.null(),
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.importId);
    if (
      !job ||
      job.status !== args.phase ||
      (job.processed ?? 0) !== args.offset
    )
      return null;
    await permitted(ctx, job);
    const business = await ctx.db.get(job.businessId);
    if (!business) fail("NOT_FOUND", "This workspace is unavailable.");
    if (business.deletionRequestedAt !== undefined) fail("CONFLICT", "This workspace is read-only.");
    const capacity = await importCapacity(ctx, business);
    const custom = capacity.custom
      ? await activeCustomFields(ctx, business._id)
      : [];
    validateMapping(job.mapping, job.headers, custom);
    const candidates = await ctx.db
      .query("importRows")
      .withIndex("by_import_row", (q) =>
        q.eq("importId", job._id).gte("rowIndex", args.offset),
      )
      .take(args.phase === "analyzing" ? 500 : 200);
    // Contact creation also reads billing, updates usage, and dispatches contact events.
    // Scan up to 200 rows, with smaller write batches for the kernel and file tags.
    const tagColumn = job.mapping.find((item) => item.field === "tags")?.column;
    let contactWrites = 0;
    let tagWrites = 0;
    const cutoff =
      args.phase === "importing"
        ? candidates.findIndex((row) => {
            if (row.status !== "valid" && row.status !== "duplicate_existing")
              return false;
            const fileTags =
              tagColumn === undefined
                ? 0
                : Math.min(20, row.cells[tagColumn]?.split(",").length ?? 0);
            tagWrites += job.tagIds.length + fileTags;
            contactWrites++;
            return contactWrites > 50 || tagWrites > 350;
          })
        : -1;
    const rows = cutoff < 0 ? candidates : candidates.slice(0, cutoff);
    const processed = args.offset + rows.length;
    if (!rows.length && processed < job.counts.total)
      fail("CONFLICT", "One or more import rows are unavailable.");
    const analyzed =
      args.phase === "analyzing"
        ? await analyzeRows(ctx, job, business, rows, custom)
        : undefined;
    const counts =
      analyzed?.counts ??
      (await commitRows(ctx, job, business, rows, custom, capacity.remaining));
    const inProgress = processed < counts.total;
    const status = inProgress
      ? args.phase
      : args.phase === "analyzing"
        ? "ready"
        : "completed";
    await ctx.db.patch(job._id, {
      status,
      counts,
      processed,
      ...(analyzed ? { newContacts: analyzed.newContacts } : {}),
      ...(status === "completed" ? { completedAt: Date.now() } : {}),
    });
    if (inProgress)
      await ctx.scheduler.runAfter(0, internal.imports.internal.runBatch, {
        ...args,
        offset: processed,
      });
    if (status === "completed") {
      const summary = `Imported ${counts.imported} new contacts and updated ${counts.updated}.`;
      await recordEvent(ctx, {
        businessId: job.businessId,
        type: "import.completed",
        at: Date.now(),
        actorUserId: job.createdBy,
        showInFeed: true,
        summary,
        metadata: {
          importId: job._id,
          imported: counts.imported,
          updated: counts.updated,
          skipped: counts.skipped,
        },
      });
      await notify(ctx, {
        businessId: job.businessId,
        type: "import_completed",
        to: { userIds: [job.createdBy] },
        title: "Contact import complete",
        body: summary,
        href: "/dashboard/contacts/import?import=" + job._id,
      });
    }
    return null;
  },
});

export const runBatch = internalAction({
  args: batchArgs,
  returns: v.null(),
  handler: async (ctx, args) => {
    try {
      await ctx.runMutation(internal.imports.internal.applyBatch, args);
    } catch (error) {
      const message = isAppError(error)
        ? error.data.message
        : "This import stopped unexpectedly. Review the progress and try another file.";
      await ctx.runMutation(internal.imports.internal.markFailed, {
        importId: args.importId,
        phase: args.phase,
        error: message,
      });
    }
    return null;
  },
});
