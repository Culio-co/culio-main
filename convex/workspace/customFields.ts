import { v } from "convex/values";
import { mutation, query, type MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { audit, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { CUSTOM_FIELD_KEY } from "../lib/render";
import { requireFeature } from "../plans/lib";
import { lit } from "../schema/_shared";

const scope = { businessId: v.id("businesses") };
const existing = { ...scope, fieldId: v.id("customFields") };
const fieldType = lit("text", "number", "date", "select", "boolean");
const labelArg = { label: v.string(), options: v.optional(v.array(v.string())) };

export const list = query({
  args: scope,
  handler: async (ctx, { businessId }) => {
    await requirePermission(ctx, businessId, "settings.manage");
    return ctx.db.query("customFields").withIndex("by_business", q => q.eq("businessId", businessId)).collect();
  },
});

function details(input: string, type: string, values?: string[]) {
  const label = input.trim();
  if (!label || label.length > 80) fail("VALIDATION", "Enter a field label of up to 80 characters.");
  if (type !== "select") return { label, options: undefined };
  const options = (values ?? []).map(value => value.trim()).filter(Boolean);
  if (!options.length || options.length > 50 || options.some(value => value.length > 80) || new Set(options).size !== options.length)
    fail("VALIDATION", "Use 1–50 distinct choices of up to 80 characters.");
  return { label, options };
}

async function activeField(ctx: MutationCtx, businessId: Id<"businesses">, id: Id<"customFields">) {
  const field = await ctx.db.get(id);
  if (field?.businessId !== businessId || field.archivedAt !== undefined) fail("NOT_FOUND", "This custom field is unavailable.");
  return field;
}

export const create = mutation({
  args: { ...scope, ...labelArg, key: v.string(), type: fieldType },
  handler: async (ctx, { businessId, key: input, type, label, options }) => {
    const { business, user } = await requirePermission(ctx, businessId, "settings.manage");
    await requireFeature(ctx, business, "custom_fields");
    const key = input.trim().toLowerCase();
    if (["__proto__", "constructor", "prototype"].includes(key) || !CUSTOM_FIELD_KEY.test(key)) fail("VALIDATION", "Use letters, numbers or underscores, starting with a letter or underscore.");
    const saved = await ctx.db.query("customFields").withIndex("by_business", q => q.eq("businessId", businessId)).collect();
    if (saved.some(field => field.key.toLowerCase() === key)) fail("CONFLICT", "This key is already reserved by a custom field.");
    const fields = details(label, type, options);
    const id = await ctx.db.insert("customFields", { businessId, key, type, ...fields, createdAt: Date.now() });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "custom_field.created",
      entityType: "custom_field", entityId: id, summary: "Created " + fields.label + "." });
    return id;
  },
});

export const update = mutation({
  args: { ...existing, ...labelArg },
  handler: async (ctx, { businessId, fieldId, label, options }) => {
    const { business, user } = await requirePermission(ctx, businessId, "settings.manage");
    await requireFeature(ctx, business, "custom_fields");
    const field = await activeField(ctx, businessId, fieldId);
    const fields = details(label, field.type, options);
    if (field.options?.some(value => !fields.options?.includes(value)))
      fail("VALIDATION", "Keep existing choices so saved contact values remain valid.");
    await ctx.db.patch(field._id, fields);
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "custom_field.updated",
      entityType: "custom_field", entityId: field._id, summary: "Updated " + fields.label + "." });
  },
});

export const archive = mutation({
  args: existing,
  handler: async (ctx, { businessId, fieldId }) => {
    const { business, user } = await requirePermission(ctx, businessId, "settings.manage");
    await requireFeature(ctx, business, "custom_fields");
    const field = await activeField(ctx, businessId, fieldId);
    await ctx.db.patch(field._id, { archivedAt: Date.now() });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "custom_field.archived",
      entityType: "custom_field", entityId: field._id, summary: "Archived " + field.label + "." });
  },
});
