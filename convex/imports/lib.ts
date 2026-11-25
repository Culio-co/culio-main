import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { can, requirePermission } from "../core/tenancy";
import { findContactByPhone } from "../core/contacts";
import { readUsage } from "../core/usage";
import { dayKey } from "../lib/time";
import { fail } from "../lib/errors";
import { getEntitlements } from "../plans/lib";

export const emptyCounts: Doc<"imports">["counts"] = {
  total: 0,
  valid: 0,
  invalid: 0,
  duplicatesInFile: 0,
  duplicatesExisting: 0,
  noConsent: 0,
  optedOut: 0,
  imported: 0,
  updated: 0,
  skipped: 0,
};

export async function getImport(
  ctx: QueryCtx,
  businessId: Id<"businesses">,
  importId: Id<"imports">,
) {
  const job = await ctx.db.get(importId);
  if (!job || job.businessId !== businessId)
    fail("NOT_FOUND", "This import is unavailable.");
  return job;
}

export async function requireReportAccess(
  ctx: QueryCtx,
  businessId: Id<"businesses">,
  importId: Id<"imports">,
) {
  const { user, member } = await requirePermission(
    ctx,
    businessId,
    "contacts.edit",
  );
  const job = await getImport(ctx, businessId, importId);
  if (job.createdBy !== user._id && !can(member.role, "contacts.export"))
    fail(
      "FORBIDDEN",
      "Ask the importer or a workspace admin for the error report.",
    );
  return { job, user };
}

export async function activeCustomFields(
  ctx: QueryCtx,
  businessId: Id<"businesses">,
) {
  const definitions = await ctx.db
    .query("customFields")
    .withIndex("by_business", (q) => q.eq("businessId", businessId))
    .collect();
  return definitions.filter((field) => field.archivedAt === undefined);
}

export async function importCapacity(
  ctx: QueryCtx,
  business: Doc<"businesses">,
) {
  const [entitlements, usage] = await Promise.all([
    getEntitlements(ctx, business),
    readUsage(ctx, business._id),
  ]);
  const max = entitlements.limits.contacts;
  return {
    count: usage.contactCount,
    remaining: max === null ? null : Math.max(0, max - usage.contactCount),
    custom: !!entitlements.features.custom_fields,
  };
}

export async function lookupPhone(
  ctx: QueryCtx,
  businessId: Id<"businesses">,
  phone: string,
) {
  const [contact, suppression] = await Promise.all([
    findContactByPhone(ctx, businessId, phone),
    ctx.db
      .query("suppressions")
      .withIndex("by_business_phone", (q) =>
        q.eq("businessId", businessId).eq("phone", phone),
      )
      .first(),
  ]);
  const optedOut =
    !!suppression ||
    contact?.consent.status === "do_not_message" ||
    contact?.optOut.sms !== undefined ||
    contact?.optOut.whatsapp !== undefined;
  return {
    contact: contact?.deletedAt === undefined ? contact : null,
    optedOut,
  };
}

export function defaultTag(day: number, timezone: string) {
  return "Imported " + dayKey(day, timezone);
}

export async function ensureTag(
  ctx: MutationCtx,
  businessId: Id<"businesses">,
  name: string,
) {
  const existing = await ctx.db
    .query("tags")
    .withIndex("by_business_name", (q) =>
      q.eq("businessId", businessId).eq("name", name),
    )
    .first();
  return (
    existing?._id ??
    ctx.db.insert("tags", {
      businessId,
      name,
      color: "#3b82f6",
      contactCount: 0,
      createdAt: Date.now(),
    })
  );
}
