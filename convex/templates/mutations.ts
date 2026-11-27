import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, type MutationCtx } from "../_generated/server";
import { findSendChannel } from "../channels/lib";
import { audit, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { DEMO_TEMPLATE_DECISION_MS } from "../messaging/providers/demo";
import { getAdapter, isDemoProvider } from "../messaging/providers";
import { lit } from "../schema/_shared";
import { cloneSystemTemplate, initialStatus, requireValidTemplate, templateVariables, type TemplateDraft } from "./lib";
import { systemTemplate } from "./system";

// Spec §7.7 `[templates.manage]`. States: draft → submitted → approved / rejected → archived.

const button = v.object({ type: lit("quick_reply", "url", "call"), text: v.string(), value: v.optional(v.string()) });
const fields = {
  name: v.string(), category: v.string(), channel: lit("whatsapp", "sms", "both"), language: v.optional(v.string()),
  body: v.string(), smsBody: v.optional(v.string()), footer: v.optional(v.string()), buttons: v.optional(v.array(button)),
  waCategory: v.optional(lit("marketing", "utility")), industry: v.optional(v.string()), bestFor: v.optional(v.string()),
};

function draftFrom(args: {
  name: string; category: string; channel: Doc<"templates">["channel"]; language?: string; body: string; smsBody?: string;
  footer?: string; buttons?: Doc<"templates">["buttons"]; waCategory?: "marketing" | "utility";
}): TemplateDraft {
  const sms = args.channel === "sms";
  return {
    name: args.name.trim(), category: args.category, channel: args.channel, language: args.language ?? "en", body: args.body.trim(),
    smsBody: args.channel === "both" ? args.smsBody?.trim() || undefined : undefined, footer: args.footer?.trim() || undefined,
    buttons: sms ? [] : args.buttons ?? [], waCategory: sms ? undefined : args.waCategory ?? "marketing",
  };
}

async function requireTemplate(ctx: MutationCtx, businessId: Id<"businesses">, templateId: Id<"templates">) {
  const template = await ctx.db.get(templateId);
  if (!template || template.businessId !== businessId) fail("NOT_FOUND", "This template no longer exists.");
  return template;
}

export const create = mutation({
  args: { businessId: v.id("businesses"), ...fields },
  returns: v.id("templates"),
  handler: async (ctx, { businessId, industry, bestFor, ...args }) => {
    const { user } = await requirePermission(ctx, businessId, "templates.manage");
    const draft = draftFrom(args);
    requireValidTemplate(draft);
    const now = Date.now();
    return ctx.db.insert("templates", {
      businessId, ...draft, industry, bestFor, variables: templateVariables(draft), status: initialStatus(draft.channel),
      createdBy: user._id, createdAt: now, updatedAt: now,
    });
  },
});

/** Editing an approved WhatsApp template creates a new draft version and returns its id; the approved one stays usable. */
export const update = mutation({
  args: { businessId: v.id("businesses"), templateId: v.id("templates"), ...fields },
  returns: v.id("templates"),
  handler: async (ctx, { businessId, templateId, industry, bestFor, ...args }) => {
    const { user } = await requirePermission(ctx, businessId, "templates.manage");
    const template = await requireTemplate(ctx, businessId, templateId);
    if (template.status === "archived") fail("CONFLICT", "Restore or duplicate an archived template before editing it.");
    if (template.status === "submitted") fail("CONFLICT", "This template is waiting for approval. Edit it after the decision.");
    const draft = draftFrom(args);
    requireValidTemplate(draft);
    const now = Date.now();
    const patch = { ...draft, industry, bestFor, variables: templateVariables(draft), rejectionReason: undefined, updatedAt: now };
    if (template.status === "approved" && template.channel !== "sms" && draft.channel !== "sms") {
      return ctx.db.insert("templates", { businessId, ...patch, status: "draft", createdBy: user._id, createdAt: now });
    }
    await ctx.db.patch(templateId, { ...patch, status: initialStatus(draft.channel), providerTemplateId: undefined, submittedAt: undefined });
    return templateId;
  },
});

/** Submits a WhatsApp template for approval through the default WhatsApp channel's adapter (demo: decided after 20 s). */
export const submit = mutation({
  args: { businessId: v.id("businesses"), templateId: v.id("templates") },
  returns: v.null(),
  handler: async (ctx, { businessId, templateId }) => {
    await requirePermission(ctx, businessId, "templates.manage");
    const template = await requireTemplate(ctx, businessId, templateId);
    if (template.channel === "sms") fail("CONFLICT", "SMS templates don't need approval.");
    if (template.status !== "draft" && template.status !== "rejected") fail("CONFLICT", "Only draft or rejected templates can be submitted.");
    requireValidTemplate(template);
    const channel = await findSendChannel(ctx, businessId, "whatsapp");
    const adapter = channel ? getAdapter(channel.provider) : null;
    if (!channel || !adapter?.submitTemplate || !isDemoProvider(channel.provider)) {
      fail("CHANNEL_NOT_READY", "Connect WhatsApp before submitting templates for approval.");
    }
    const result = await adapter.submitTemplate({ channel, secrets: null, template });
    const submittedAt = Date.now();
    await ctx.db.patch(templateId, {
      status: "submitted", submittedAt, providerTemplateId: result.providerTemplateId, providerTemplateName: template.systemKey ?? `culio_${templateId}`,
      rejectionReason: undefined, updatedAt: submittedAt,
    });
    await ctx.scheduler.runAfter(DEMO_TEMPLATE_DECISION_MS, internal.messaging.demo.templateDecision, { templateId, submittedAt });
    return null;
  },
});

export const archive = mutation({
  args: { businessId: v.id("businesses"), templateId: v.id("templates") },
  returns: v.null(),
  handler: async (ctx, { businessId, templateId }) => {
    const { user } = await requirePermission(ctx, businessId, "templates.manage");
    const template = await requireTemplate(ctx, businessId, templateId);
    await ctx.db.patch(templateId, { status: "archived", updatedAt: Date.now() });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "template.archived", entityType: "template", entityId: templateId, summary: `Archived template “${template.name}”.` });
    return null;
  },
});

/** Copy as a new draft ("Copy of …"); SMS-only copies are approved immediately. */
export const duplicate = mutation({
  args: { businessId: v.id("businesses"), templateId: v.id("templates") },
  returns: v.id("templates"),
  handler: async (ctx, { businessId, templateId }) => {
    const { user } = await requirePermission(ctx, businessId, "templates.manage");
    const template = await requireTemplate(ctx, businessId, templateId);
    const now = Date.now();
    return ctx.db.insert("templates", {
      businessId, name: `Copy of ${template.name}`.slice(0, 80), category: template.category, industry: template.industry, bestFor: template.bestFor,
      channel: template.channel, language: template.language, body: template.body, smsBody: template.smsBody, variables: template.variables,
      buttons: template.buttons, footer: template.footer, waCategory: template.waCategory, status: initialStatus(template.channel),
      createdBy: user._id, createdAt: now, updatedAt: now,
    });
  },
});

/** "Use template" from the Culio library: an independent draft copy in this business. */
export const useSystem = mutation({
  args: { businessId: v.id("businesses"), systemKey: v.string() },
  returns: v.id("templates"),
  handler: async (ctx, { businessId, systemKey }) => {
    const { user } = await requirePermission(ctx, businessId, "templates.manage");
    const template = systemTemplate(systemKey);
    if (!template) fail("NOT_FOUND", "This library template no longer exists.");
    return cloneSystemTemplate(ctx, { businessId, template, createdBy: user._id });
  },
});
