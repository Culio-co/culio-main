import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { query } from "../_generated/server";
import { requireMember } from "../core/tenancy";
import { fail } from "../lib/errors";
import { lit } from "../schema/_shared";
import { validateTemplate } from "./lib";
import { SYSTEM_TEMPLATES } from "./system";

// Spec §7.7. Every member can read templates.

const status = lit("draft", "submitted", "approved", "rejected", "archived");
const channel = lit("whatsapp", "sms", "both");

/** "My templates", newest first. Archived templates only when asked for by status. */
export const list = query({
  args: { businessId: v.id("businesses"), status: v.optional(status), channel: v.optional(channel), paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await requireMember(ctx, args.businessId);
    const base = args.status
      ? ctx.db.query("templates").withIndex("by_business_status", q => q.eq("businessId", args.businessId).eq("status", args.status!))
      : ctx.db.query("templates").withIndex("by_business_status", q => q.eq("businessId", args.businessId)).filter(q => q.neq(q.field("status"), "archived"));
    const filtered = args.channel ? base.filter(q => q.eq(q.field("channel"), args.channel!)) : base;
    return filtered.order("desc").paginate(args.paginationOpts);
  },
});

/** One template plus the editor's validation warnings. */
export const get = query({
  args: { businessId: v.id("businesses"), templateId: v.id("templates") },
  handler: async (ctx, { businessId, templateId }) => {
    await requireMember(ctx, businessId);
    const template = await ctx.db.get(templateId);
    if (!template || template.businessId !== businessId) fail("NOT_FOUND", "This template no longer exists.");
    return { template, warnings: validateTemplate({ ...template, footer: template.footer }).warnings };
  },
});

/** The Culio library (system catalog), filtered, with whether this business already has a copy. */
export const library = query({
  args: { businessId: v.id("businesses"), industry: v.optional(v.string()), category: v.optional(v.string()), channel: v.optional(channel) },
  handler: async (ctx, args) => {
    await requireMember(ctx, args.businessId);
    const entries = SYSTEM_TEMPLATES.filter(template =>
      (!args.industry || !template.industry || template.industry === args.industry) &&
      (!args.category || template.category === args.category) &&
      (!args.channel || template.channel === args.channel || template.channel === "both"));
    const result = [];
    for (const template of entries) {
      const copy = await ctx.db.query("templates").withIndex("by_business_system_key", q => q.eq("businessId", args.businessId).eq("systemKey", template.systemKey)).first();
      result.push({ ...template, inBusiness: !!copy });
    }
    return result;
  },
});

/** Picker for campaigns, automations and the Inbox composer. `approvedOnly` hides drafts and rejected templates. */
export const listForPicker = query({
  args: { businessId: v.id("businesses"), channel: lit("whatsapp", "sms"), approvedOnly: v.optional(v.boolean()) },
  handler: async (ctx, { businessId, channel: wanted, approvedOnly }) => {
    await requireMember(ctx, businessId);
    const rows = approvedOnly
      ? await ctx.db.query("templates").withIndex("by_business_status", q => q.eq("businessId", businessId).eq("status", "approved")).order("desc").take(200)
      : await ctx.db.query("templates").withIndex("by_business_status", q => q.eq("businessId", businessId)).order("desc").take(200);
    return rows
      .filter(template => template.status !== "archived" && (template.channel === wanted || template.channel === "both"))
      .slice(0, 100)
      .map(template => ({
        _id: template._id, name: template.name, category: template.category, channel: template.channel, status: template.status,
        body: wanted === "sms" ? template.smsBody ?? template.body : template.body, variables: template.variables,
        rejectionReason: template.rejectionReason, lastUsedAt: template.lastUsedAt,
      }));
  },
});
