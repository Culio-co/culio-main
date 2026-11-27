import type { Doc } from "../_generated/dataModel";
import { CUSTOM_FIELD_KEY, extractVariables } from "../lib/render";
import { smsSegments } from "../lib/sms";

// Spec §7.7 template rules. Pure (no server imports) so the editor can validate as you type.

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

/** SMS-only templates skip approval (`approved` on save); anything with WhatsApp starts as a draft. */
export function initialStatus(channel: Doc<"templates">["channel"]): "draft" | "approved" {
  return channel === "sms" ? "approved" : "draft";
}

export function templateVariables(draft: Pick<TemplateDraft, "body" | "smsBody" | "footer">): string[] {
  return extractVariables([draft.body, draft.smsBody ?? "", draft.footer ?? ""].join("\n"));
}

