import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, type MutationCtx } from "../_generated/server";
import { upsertContactByPhone } from "../core/contacts";
import { audit, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { normalizePhone } from "../lib/phone";
import { requireFeature, requireWithinLimit } from "../plans/lib";
import { lit } from "../schema/_shared";
import { automationGraph } from "../schema/automations";
import { linearGraph, MAX_NODES, triggerNode, type Graph } from "./graph";
import { finishRun, saveSnapshot, startRun, stopRunsForAutomation } from "./lib";
import { systemAutomation } from "./system";
import { requireAutomation, validateAutomation } from "./validation";

// Spec §7.6 mutations `[automations.manage]`.

const MAX_ENROL = 200;

async function load(ctx: MutationCtx, businessId: Id<"businesses">, automationId: Id<"automations">) {
  const automation = await requireAutomation(ctx, businessId, automationId);
  if (!automation) fail("NOT_FOUND", "This automation no longer exists.");
  return automation;
}

function cleanName(name: string) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 80) fail("VALIDATION", "Give the automation a name of up to 80 characters.", { field: "name" });
  return trimmed;
}

function triggerFields(graph: Graph) {
  const trigger = triggerNode(graph);
  const { type, ...config } = (trigger?.config ?? {}) as Record<string, unknown> & { type?: string };
  return { triggerType: type ?? "manual", triggerConfig: config };
}

/** Points WhatsApp sends at the business's approved copy of a system template when one exists. */
async function resolveTemplateKeys(ctx: MutationCtx, businessId: Id<"businesses">, graph: Graph): Promise<Graph> {
  const nodes = [];
  for (const node of graph.nodes) {
    const key = node.config.templateSystemKey;
    if (node.type === "send_whatsapp" && typeof key === "string") {
      const template = await ctx.db.query("templates").withIndex("by_business_system_key", q => q.eq("businessId", businessId).eq("systemKey", key)).first();
      const { templateSystemKey, ...config } = node.config;
      void templateSystemKey;
      nodes.push({ ...node, config: template?.status === "approved" ? { ...config, templateId: template._id } : config });
    } else nodes.push(node);
  }
  return { ...graph, nodes };
}

async function insertDraft(ctx: MutationCtx, args: { businessId: Id<"businesses">; createdBy: string; name: string; description?: string; category: string; systemKey?: string; graph: Graph; reentry: Doc<"automations">["settings"]["reentry"] }) {
  const now = Date.now();
  return ctx.db.insert("automations", {
    businessId: args.businessId, name: args.name, description: args.description, category: args.category, systemKey: args.systemKey, status: "draft",
    ...triggerFields(args.graph), graph: args.graph, version: 1, settings: { reentry: args.reentry, respectQuietHours: true },
    createdBy: args.createdBy, createdAt: now, updatedAt: now,
  });
}

export const createFromTemplate = mutation({
  args: { businessId: v.id("businesses"), systemKey: v.string(), name: v.optional(v.string()) },
  returns: v.id("automations"),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(ctx, args.businessId, "automations.manage");
    const template = systemAutomation(args.systemKey);
    if (!template) fail("NOT_FOUND", "This automation template no longer exists.");
    return insertDraft(ctx, {
      businessId: args.businessId, createdBy: user._id, name: args.name ? cleanName(args.name) : template.name, description: template.description,
      category: template.category, systemKey: template.systemKey, graph: await resolveTemplateKeys(ctx, args.businessId, template.graph), reentry: template.reentry,
    });
  },
});

export const create = mutation({
  args: { businessId: v.id("businesses"), name: v.string(), category: v.optional(v.string()) },
  returns: v.id("automations"),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(ctx, args.businessId, "automations.manage");
    return insertDraft(ctx, {
      businessId: args.businessId, createdBy: user._id, name: cleanName(args.name), category: args.category ?? "custom", reentry: "after_completion",
      graph: linearGraph([{ id: "trigger", type: "trigger", config: { type: "manual" } }, { id: "end", type: "stop" }]),
    });
  },
});

/** Saves the draft graph (autosave). Active automations keep running their published version until re-activated. */
export const updateGraph = mutation({
  args: { businessId: v.id("businesses"), automationId: v.id("automations"), graph: automationGraph },
  returns: v.object({ version: v.number() }),
  handler: async (ctx, { businessId, automationId, graph }) => {
    await requirePermission(ctx, businessId, "automations.manage");
    const automation = await load(ctx, businessId, automationId);
    if (automation.status === "archived") fail("CONFLICT", "Archived automations can't be edited. Duplicate it instead.");
    if (graph.nodes.length > MAX_NODES) fail("VALIDATION", `Use at most ${MAX_NODES} blocks.`);
    const version = automation.version + 1;
    await ctx.db.patch(automationId, {
      graph, version, updatedAt: Date.now(),
      ...(automation.status === "draft" ? triggerFields(graph as Graph) : {}),
    });
    return { version };
  },
});

export const updateDetails = mutation({
  args: {
    businessId: v.id("businesses"), automationId: v.id("automations"), name: v.optional(v.string()), description: v.optional(v.string()),
    reentry: v.optional(lit("never", "after_completion", "always")), respectQuietHours: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.businessId, "automations.manage");
    const automation = await load(ctx, args.businessId, args.automationId);
    await ctx.db.patch(automation._id, {
      ...(args.name !== undefined ? { name: cleanName(args.name) } : {}),
      ...(args.description !== undefined ? { description: args.description.trim() || undefined } : {}),
      settings: { reentry: args.reentry ?? automation.settings.reentry, respectQuietHours: args.respectQuietHours ?? automation.settings.respectQuietHours },
      updatedAt: Date.now(),
    });
    return null;
  },
});

/**
 * Publishes the draft and activates (§7.6): validation must pass; `automations` feature and the
 * `activeAutomations` limit apply. New runs use this version; in-flight runs keep theirs.
 */
export const activate = mutation({
  args: { businessId: v.id("businesses"), automationId: v.id("automations") },
  returns: v.object({ version: v.number() }),
  handler: async (ctx, { businessId, automationId }) => {
    const { user, business } = await requirePermission(ctx, businessId, "automations.manage");
    const automation = await load(ctx, businessId, automationId);
    if (automation.status === "archived") fail("CONFLICT", "Archived automations can't be activated. Duplicate it instead.");
    const graph = automation.graph as Graph;
    const { errors } = await validateAutomation(ctx, automation, graph);
    if (errors.length > 0) fail("VALIDATION", errors[0].message, { field: "graph", nodeId: errors[0].nodeId });
    await requireFeature(ctx, business, "automations");
    if (automation.status !== "active") {
      const active = await ctx.db.query("automations").withIndex("by_business_status", q => q.eq("businessId", businessId).eq("status", "active")).take(1000);
      await requireWithinLimit(ctx, business, "activeAutomations", active.length + 1);
    }
    await saveSnapshot(ctx, automation, automation.version, graph);
    await ctx.db.patch(automationId, {
      status: "active", publishedGraph: graph, publishedVersion: automation.version, ...triggerFields(graph), updatedAt: Date.now(),
    });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "automation.activated", entityType: "automation", entityId: automationId, summary: `Activated “${automation.name}” (version ${automation.version}).` });
    return { version: automation.version };
  },
});

/** Stops new runs; runs in progress finish. */
export const pause = mutation({
  args: { businessId: v.id("businesses"), automationId: v.id("automations") },
  returns: v.null(),
  handler: async (ctx, { businessId, automationId }) => {
    const { user } = await requirePermission(ctx, businessId, "automations.manage");
    const automation = await load(ctx, businessId, automationId);
    if (automation.status !== "active") fail("CONFLICT", "Only active automations can be paused.");
    await ctx.db.patch(automationId, { status: "paused", updatedAt: Date.now() });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "automation.paused", entityType: "automation", entityId: automationId, summary: `Paused “${automation.name}”.` });
    return null;
  },
});

/** Archives and stops runs in progress. */
export const archive = mutation({
  args: { businessId: v.id("businesses"), automationId: v.id("automations") },
  returns: v.object({ stoppedRuns: v.number() }),
  handler: async (ctx, { businessId, automationId }) => {
    const { user } = await requirePermission(ctx, businessId, "automations.manage");
    const automation = await load(ctx, businessId, automationId);
    await ctx.db.patch(automationId, { status: "archived", updatedAt: Date.now() });
    const stoppedRuns = await stopRunsForAutomation(ctx, automationId, "automation_archived");
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "automation.archived", entityType: "automation", entityId: automationId, summary: `Archived “${automation.name}”.` });
    return { stoppedRuns };
  },
});

export const duplicate = mutation({
  args: { businessId: v.id("businesses"), automationId: v.id("automations") },
  returns: v.id("automations"),
  handler: async (ctx, { businessId, automationId }) => {
    const { user } = await requirePermission(ctx, businessId, "automations.manage");
    const automation = await load(ctx, businessId, automationId);
    return insertDraft(ctx, {
      businessId, createdBy: user._id, name: `Copy of ${automation.name}`.slice(0, 80), description: automation.description, category: automation.category,
      graph: automation.graph as Graph, reentry: automation.settings.reentry,
    });
  },
});

/** "Enrol in automation" for up to 200 contacts. Re-entry and consent rules apply; returns how many started. */
export const enrol = mutation({
  args: { businessId: v.id("businesses"), automationId: v.id("automations"), contactIds: v.array(v.id("contacts")) },
  returns: v.object({ started: v.number(), skipped: v.number() }),
  handler: async (ctx, { businessId, automationId, contactIds }) => {
    await requirePermission(ctx, businessId, "automations.manage");
    const automation = await load(ctx, businessId, automationId);
    if (automation.status !== "active") fail("CONFLICT", "Activate the automation before enrolling contacts.");
    const unique = [...new Set(contactIds)];
    if (unique.length > MAX_ENROL) fail("VALIDATION", `Enrol at most ${MAX_ENROL} contacts at a time.`, { field: "contactIds" });
    let started = 0;
    for (const contactId of unique) if (await startRun(ctx, { automation, contactId })) started++;
    return { started, skipped: unique.length - started };
  },
});

export const stopRun = mutation({
  args: { businessId: v.id("businesses"), runId: v.id("automationRuns") },
  returns: v.null(),
  handler: async (ctx, { businessId, runId }) => {
    await requirePermission(ctx, businessId, "inbox.manage");
    const run = await ctx.db.get(runId);
    if (!run || run.businessId !== businessId) fail("NOT_FOUND", "This run no longer exists.");
    if (["completed", "stopped", "failed"].includes(run.status)) return null;
    await finishRun(ctx, run, "stopped", "stopped_by_user");
    return null;
  },
});

/**
 * "Send test to my phone" (§7.6): a real run of the current draft for the member's number, marked
 * as a test (waits shortened to 5 s, no stats, consent checks skipped for the member's own phone).
 */
export const testRun = mutation({
  args: { businessId: v.id("businesses"), automationId: v.id("automations"), phone: v.string() },
  returns: v.id("automationRuns"),
  handler: async (ctx, args) => {
    const { user, business } = await requirePermission(ctx, args.businessId, "automations.manage");
    const automation = await load(ctx, args.businessId, args.automationId);
    const graph = automation.graph as Graph;
    const { errors } = await validateAutomation(ctx, automation, graph);
    if (errors.length > 0) fail("VALIDATION", errors[0].message, { field: "graph", nodeId: errors[0].nodeId });
    const normalized = normalizePhone(args.phone, business.country);
    if (!normalized) fail("VALIDATION", "Enter a valid phone number, including the country code for international numbers.", { field: "phone" });
    const { contactId } = await upsertContactByPhone(ctx, {
      businessId: business._id, phone: normalized.phone, source: "manual", sourceDetail: "automation_test",
      actor: { type: "user", userId: user._id }, defaults: { firstName: user.name.split(" ")[0] || undefined, lifecycleStage: "lead" },
    });
    await saveSnapshot(ctx, automation, automation.version, graph);
    const runId = await startRun(ctx, { automation, contactId, isTest: true, version: automation.version });
    if (!runId) fail("CONFLICT", "A test run is already in progress for this number. Wait for it to finish or stop it.");
    return runId;
  },
});
