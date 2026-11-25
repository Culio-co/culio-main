import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { CUSTOM_FIELD_KEY } from "../core/contacts";
import { fail } from "../lib/errors";
import { smsSegments } from "../lib/sms";
import { extractVariables } from "../messaging/lib";
import { DEFAULT_SEED, INDUSTRY_SEED, systemTemplate, type SystemTemplate } from "./system";

// Spec §7.7 template rules, shared by mutations, seeding and the editor (via validateTemplate).

/** Variables a template may use (§7.5 step 4). Custom fields are `custom.<key>`. */
export const TEMPLATE_VARIABLES = [
  "first_name", "last_name", "full_name", "business_name", "city", "preferred_service",
  "last_visit_date", "branch_name", "staff_name", "appointment_date",
] as const;

export const TEMPLATE_CATEGORIES = [
  "promo", "winback", "appointment_reminder", "enquiry_follow_up", "review_request", "referral_request", "event_invite", "announcement",
  "lead_qualification", "quote_request", "admissions", "payment_reminder", "post_service", "birthday",
] as const;

export const WHATSAPP_BODY_LIMIT = 1_024;
export const SMS_SEGMENT_WARNING = 3;

export type TemplateDraft = {
  name: string; category: string; channel: Doc<"templates">["channel"]; language: string; body: string; smsBody?: string;
  footer?: string; buttons: Doc<"templates">["buttons"]; waCategory?: "marketing" | "utility";
};

export function isAllowedVariable(name: string): boolean {
  if ((TEMPLATE_VARIABLES as readonly string[]).includes(name)) return true;
  return name.startsWith("custom.") && CUSTOM_FIELD_KEY.test(name.slice("custom.".length));
}

/** Errors (`{ field, message }`) block saving; warnings are shown in the editor. */
export function validateTemplate(draft: TemplateDraft): { errors: Array<{ field: string; message: string }>; warnings: string[] } {
  const errors: Array<{ field: string; message: string }> = [];
  const warnings: string[] = [];
  const name = draft.name.trim();
  if (!name || name.length > 80) errors.push({ field: "name", message: "Give the template a name of up to 80 characters." });
  if (!(TEMPLATE_CATEGORIES as readonly string[]).includes(draft.category)) errors.push({ field: "category", message: "Choose a category." });
  if (!/^[a-z]{2}(_[A-Z]{2})?$/.test(draft.language)) errors.push({ field: "language", message: "Choose a language." });
  const body = draft.body.trim();
  if (!body) errors.push({ field: "body", message: "Write the message." });
  const whatsapp = draft.channel !== "sms";
  const sms = draft.channel !== "whatsapp";
  for (const [field, text] of [["body", draft.body], ["smsBody", draft.smsBody ?? ""], ["footer", draft.footer ?? ""]] as const) {
    const unknown = extractVariables(text).filter(variable => !isAllowedVariable(variable));
    if (unknown.length > 0) errors.push({ field, message: `Unknown variable${unknown.length > 1 ? "s" : ""}: ${unknown.map(v => `{{${v}}}`).join(", ")}.` });
  }
  if (whatsapp) {
    if (body.length > WHATSAPP_BODY_LIMIT) errors.push({ field: "body", message: `WhatsApp messages can be up to ${WHATSAPP_BODY_LIMIT} characters.` });
    if (draft.waCategory !== "utility" && (/^\{\{/.test(body) || /\}\}$/.test(body))) {
      errors.push({ field: "body", message: "WhatsApp marketing templates can't start or end with a variable." });
    }
    const quick = draft.buttons.filter(button => button.type === "quick_reply").length;
    const action = draft.buttons.length - quick;
    if ((quick > 0 && action > 0) || quick > 3 || action > 2) {
      errors.push({ field: "buttons", message: "Use up to 3 quick replies, or up to 2 link or call buttons." });
    }
    for (const button of draft.buttons) {
      if (!button.text.trim() || button.text.length > 25) errors.push({ field: "buttons", message: "Button labels must be 1–25 characters." });
      if (button.type !== "quick_reply" && !button.value?.trim()) errors.push({ field: "buttons", message: "Link and call buttons need a URL or phone number." });
    }
  } else if (draft.buttons.length > 0) {
    errors.push({ field: "buttons", message: "SMS templates can't have buttons." });
  }
  if (sms) {
    const segments = smsSegments(draft.smsBody ?? draft.body).segments;
    if (segments > SMS_SEGMENT_WARNING) warnings.push(`The SMS version uses ${segments} segments; each segment costs a credit.`);
  }
  return { errors, warnings };
}

export function requireValidTemplate(draft: TemplateDraft) {
  const { errors } = validateTemplate(draft);
  if (errors.length > 0) fail("VALIDATION", errors[0].message, { field: errors[0].field });
}

/** SMS-only templates skip approval (`approved` on save); anything with WhatsApp starts as a draft. */
export function initialStatus(channel: Doc<"templates">["channel"]): "draft" | "approved" {
  return channel === "sms" ? "approved" : "draft";
}

export function templateVariables(draft: Pick<TemplateDraft, "body" | "smsBody" | "footer">): string[] {
  return extractVariables([draft.body, draft.smsBody ?? "", draft.footer ?? ""].join("\n"));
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
export async function seedDemo(ctx: MutationCtx, businessId: Id<"businesses">): Promise<Id<"templates">[]> {
  const business = await ctx.db.get(businessId);
  if (!business) fail("NOT_FOUND", "This workspace no longer exists.");
  const keys = (business.industry && INDUSTRY_SEED[business.industry]) || DEFAULT_SEED;
  const ids: Id<"templates">[] = [];
  for (const key of keys) {
    const template = systemTemplate(key);
    if (!template) continue;
    const existing = await ctx.db.query("templates").withIndex("by_business_system_key", q => q.eq("businessId", businessId).eq("systemKey", key)).first();
    ids.push(existing?._id ?? await cloneSystemTemplate(ctx, { businessId, template, createdBy: "system", status: "approved" }));
  }
  return ids;
}
