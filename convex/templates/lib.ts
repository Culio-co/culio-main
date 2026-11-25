import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { fail } from "../lib/errors";
import { DEFAULT_SEED, INDUSTRY_SEED, systemTemplate, type SystemTemplate } from "./system";

// Spec §7.7 template rules, shared by mutations, seeding and the editor (via validateTemplate).

export * from "./rules";
import { initialStatus, templateVariables, validateTemplate, type TemplateDraft } from "./rules";

export function requireValidTemplate(draft: TemplateDraft) {
  const { errors } = validateTemplate(draft);
  if (errors.length > 0) fail("VALIDATION", errors[0].message, { field: errors[0].field });
}

/** Inserts an independent copy of a system template into the business. */
export async function cloneSystemTemplate(ctx: MutationCtx, args: {
  businessId: Id<"businesses">; template: SystemTemplate; createdBy: string; status?: "draft" | "approved";
}): Promise<Id<"templates">> {
  const { template } = args;
  const now = Date.now();
  return ctx.db.insert("templates", {
    businessId: args.businessId, name: template.name, systemKey: template.systemKey, category: template.category,
    industry: template.industry, bestFor: template.bestFor, channel: template.channel, language: "en",
    body: template.body, smsBody: template.smsBody, footer: template.footer, buttons: template.buttons ?? [],
    variables: templateVariables(template), waCategory: template.channel === "sms" ? undefined : template.waCategory,
    status: args.status ?? initialStatus(template.channel), createdBy: args.createdBy, createdAt: now, updatedAt: now,
  });
}

/**
 * Demo seed (§7.7): the six system templates most relevant to the business industry, approved.
 * Idempotent: templates already cloned (same systemKey) are skipped. Called by B's demo seed (B1.7).
 */
export async function seedDemo(ctx: MutationCtx, businessId: Id<"businesses">, created?: Id<"templates">[]): Promise<Id<"templates">[]> {
  const business = await ctx.db.get(businessId);
  if (!business) fail("NOT_FOUND", "This workspace no longer exists.");
  const keys = (business.industry && INDUSTRY_SEED[business.industry]) || DEFAULT_SEED;
  const ids: Id<"templates">[] = [];
  for (const key of keys) {
    const template = systemTemplate(key);
    if (!template) continue;
    const existing = await ctx.db.query("templates").withIndex("by_business_system_key", q => q.eq("businessId", businessId).eq("systemKey", key)).first();
    if (existing) {
      ids.push(existing._id);
    } else {
      const id = await cloneSystemTemplate(ctx, { businessId, template, createdBy: "system", status: "approved" });
      ids.push(id);
      created?.push(id);
    }
  }
  return ids;
}
