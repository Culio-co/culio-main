import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { mutation, query } from "../_generated/server";
import { findContactByPhone, optOutContact } from "../core/contacts";
import { audit, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { normalizePhone } from "../lib/phone";
import { lit } from "../schema/_shared";

const scope = { businessId: v.id("businesses") };
const channel = lit("all", "whatsapp", "sms");
const manage = "settings.manage";

export const list = query({
  args: { ...scope, phone: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { businessId, phone, paginationOpts }) => {
    const { business } = await requirePermission(ctx, businessId, manage);
    if (!phone.trim()) return ctx.db.query("suppressions").withIndex("by_business_time", q => q.eq("businessId", businessId)).order("desc").paginate(paginationOpts);
    const prefix = normalizePhone(phone, business.country)?.phone ?? ("+" + phone.replace(/\D/g, ""));
    return ctx.db.query("suppressions").withIndex("by_business_phone", q =>
      q.eq("businessId", businessId).gte("phone", prefix).lt("phone", prefix + "\uffff")).paginate(paginationOpts);
  },
});

async function addNumber(ctx: MutationCtx, business: Doc<"businesses">, userId: string, phone: string, kind: Doc<"suppressions">["channel"], source: "manual" | "import") {
  const businessId = business._id;
  const existing = await ctx.db.query("suppressions").withIndex("by_business_phone", q =>
    q.eq("businessId", businessId).eq("phone", phone)).collect();
  if (existing.some(row => row.channel === "all" || row.channel === kind)) return false;
  const contact = await findContactByPhone(ctx, businessId, phone);
  if (contact && contact.deletedAt === undefined) await optOutContact(ctx, {
    contactId: contact._id, channel: kind, reason: source, source: "settings_suppression",
    actor: { type: "user", userId },
  });
  else await ctx.db.insert("suppressions", { businessId, phone, channel: kind, reason: source, createdBy: userId, createdAt: Date.now() });
  await audit(ctx, { businessId, actorType: "user", actorUserId: userId, action: "suppression.added",
    entityType: "suppression", summary: "Number added to the suppression list.", metadata: { phone, channel: kind, source },
  });
  return true;
}

export const add = mutation({
  args: { ...scope, phone: v.string(), channel },
  handler: async (ctx, args) => {
    const { business, user } = await requirePermission(ctx, args.businessId, manage);
    const normalized = normalizePhone(args.phone, business.country);
    if (!normalized) fail("VALIDATION", "Enter a valid phone number.");
    return addNumber(ctx, business, user._id, normalized.phone, args.channel, "manual");
  },
});

export const importBatch = mutation({
  args: { ...scope, rows: v.array(v.object({ phone: v.string(), channel })) },
  handler: async (ctx, { businessId, rows }) => {
    const { business, user } = await requirePermission(ctx, businessId, manage);
    if (rows.length > 50) fail("VALIDATION", "Import up to 50 numbers per batch.");
    const result = { added: 0, skipped: 0, invalid: 0 };
    for (const row of rows) {
      const normalized = normalizePhone(row.phone, business.country);
      if (!normalized) result.invalid++;
      else if (await addNumber(ctx, business, user._id, normalized.phone, row.channel, "import")) result.added++;
      else result.skipped++;
    }
    return result;
  },
});

export const remove = mutation({
  args: { ...scope, suppressionId: v.id("suppressions"), reason: v.string() },
  handler: async (ctx, { businessId, suppressionId, reason: input }) => {
    const { user } = await requirePermission(ctx, businessId, manage);
    const reason = input.trim();
    if (!reason || reason.length > 250) fail("VALIDATION", "Enter a removal reason of up to 250 characters.");
    const row = await ctx.db.get(suppressionId);
    if (!row || row.businessId !== businessId) fail("NOT_FOUND", "Suppression entry not found.");
    await ctx.db.delete(suppressionId);
    const contact = await findContactByPhone(ctx, businessId, row.phone);
    if (contact && contact.deletedAt === undefined) {
      const others = await ctx.db.query("suppressions").withIndex("by_business_phone", q =>
        q.eq("businessId", businessId).eq("phone", row.phone)).collect();
      const optOut = { ...contact.optOut };
      for (const kind of ["sms", "whatsapp"] as const) {
        if ((row.channel === "all" || row.channel === kind) && !others.some(other => other.channel === "all" || other.channel === kind))
          delete optOut[kind];
      }
      await ctx.db.patch(contact._id, { optOut, updatedAt: Date.now() });
    }
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "suppression.removed",
      entityType: "suppression", entityId: suppressionId, summary: "Number removed from the suppression list.",
      metadata: { phone: row.phone, channel: row.channel, reason },
    });
  },
});

const auditArgs = { ...scope, from: v.number(), to: v.number(), paginationOpts: paginationOptsValidator };
export const consentAudit = query({
  args: { ...auditArgs, status: v.optional(lit("granted", "service_only", "unknown", "do_not_message")) },
  handler: async (ctx, { businessId, from, to, paginationOpts, status }) => {
    await requirePermission(ctx, businessId, manage);
    const rows = ctx.db.query("consentEvents").withIndex("by_business_time", q =>
      q.eq("businessId", businessId).gte("at", from).lte("at", to)).order("desc");
    return (status ? rows.filter(q => q.eq(q.field("to"), status)) : rows).paginate({ ...paginationOpts, maximumRowsRead: 5000 });
  },
});

export const suppressionAudit = query({
  args: { ...auditArgs, action: v.optional(lit("suppression.added", "suppression.removed")) },
  handler: async (ctx, { businessId, from, to, paginationOpts, action }) => {
    await requirePermission(ctx, businessId, manage);
    const rows = ctx.db.query("auditLog").withIndex("by_business_entity", q =>
      q.eq("businessId", businessId).eq("entityType", "suppression").gte("at", from).lte("at", to)).order("desc");
    return (action ? rows.filter(q => q.eq(q.field("action"), action)) : rows).paginate({ ...paginationOpts, maximumRowsRead: 5000 });
  },
});
