import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { readEntityStats } from "../core/events";
import { requireMember } from "../core/tenancy";
import { fail } from "../lib/errors";
import { renderMessage } from "../lib/render";
import { resolveVariables } from "../messaging/lib";
import { evaluateContact } from "../segments/lib";
import { compareContext, matchChoice, nextNodeId, triggerNode, TRIGGER_LABELS, waitMs, type Graph, type TriggerType } from "./graph";
import { SYSTEM_AUTOMATIONS } from "./system";
import { requireAutomation, validateAutomation } from "./validation";

// Spec §7.6 queries: any member can read automations and their runs.

async function load(ctx: QueryCtx, businessId: Id<"businesses">, automationId: Id<"automations">) {
  const automation = await requireAutomation(ctx, businessId, automationId);
  if (!automation) fail("NOT_FOUND", "This automation no longer exists.");
  return automation;
}

async function stats(ctx: QueryCtx, automationId: Id<"automations">) {
  const counts = await readEntityStats(ctx, "automation", automationId);
  const nodes = Object.fromEntries(Object.entries(counts).filter(([key]) => key.startsWith("node:")).map(([key, value]) => [key.slice(5), value]));
  return { entered: counts.entered ?? 0, completed: counts.completed ?? 0, failed: counts.failed ?? 0, replies: counts.replies ?? 0, conversions: counts.conversions ?? 0, sent: counts.sent ?? 0, nodes };
}

export const list = query({
  args: { businessId: v.id("businesses"), includeArchived: v.optional(v.boolean()), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { businessId, includeArchived, paginationOpts }) => {
    await requireMember(ctx, businessId);
    const base = ctx.db.query("automations").withIndex("by_business", q => q.eq("businessId", businessId)).order("desc");
    const page = await (includeArchived ? base : base.filter(q => q.neq(q.field("status"), "archived"))).paginate(paginationOpts);
    return {
      ...page,
      page: await Promise.all(page.page.map(async automation => {
        const trigger = triggerNode(automation.graph as Graph);
        const triggerType = String(trigger?.config.type ?? automation.triggerType) as TriggerType;
        return {
          _id: automation._id, name: automation.name, description: automation.description, category: automation.category, status: automation.status,
          systemKey: automation.systemKey, triggerType, triggerLabel: TRIGGER_LABELS[triggerType] ?? triggerType,
          channels: [...new Set((automation.graph as Graph).nodes.flatMap(node => node.type === "send_sms" || (node.type === "ask_question" && node.config.channel === "sms") ? ["sms"]
            : node.type === "send_whatsapp" || node.type === "ask_question" ? ["whatsapp"] : []))],
          lastRunAt: automation.lastRunAt, hasUnpublishedChanges: automation.publishedVersion !== undefined && automation.publishedVersion !== automation.version,
          stats: await stats(ctx, automation._id),
        };
      })),
    };
  },
});

/** Automation, draft validation (errors and warnings) and stats including per-block counts. */
export const get = query({
  args: { businessId: v.id("businesses"), automationId: v.id("automations") },
  handler: async (ctx, { businessId, automationId }) => {
    await requireMember(ctx, businessId);
    const automation = await load(ctx, businessId, automationId);
    const validation = await validateAutomation(ctx, automation, automation.graph as Graph);
    const activeRuns = (await Promise.all(["running", "waiting_time", "waiting_reply"].map(status =>
      ctx.db.query("automationRuns").withIndex("by_automation_status", q => q.eq("automationId", automationId).eq("status", status as "running")).take(100)))).flat().filter(run => !run.isTest).length;
    return { automation, validation, stats: await stats(ctx, automationId), activeRuns, hasUnpublishedChanges: automation.publishedVersion !== automation.version };
  },
});

export const runs = query({
  args: { businessId: v.id("businesses"), automationId: v.id("automations"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { businessId, automationId, paginationOpts }) => {
    await requireMember(ctx, businessId);
    await load(ctx, businessId, automationId);
    const page = await ctx.db.query("automationRuns").withIndex("by_automation_contact", q => q.eq("automationId", automationId)).order("desc").paginate(paginationOpts);
    return {
      ...page,
      page: await Promise.all(page.page.map(async run => {
        const contact = await ctx.db.get(run.contactId);
        return {
          _id: run._id, status: run.status, isTest: run.isTest, startedAt: run.startedAt, endedAt: run.endedAt, endReason: run.endReason,
          currentNodeId: run.currentNodeId, waitUntil: run.waitUntil, conversationId: run.conversationId,
          contactName: [contact?.firstName, contact?.lastName].filter(Boolean).join(" ") || contact?.phone || "Deleted contact",
        };
      })),
    };
  },
});

export const runDetail = query({
  args: { businessId: v.id("businesses"), runId: v.id("automationRuns") },
  handler: async (ctx, { businessId, runId }) => {
    await requireMember(ctx, businessId);
    const run = await ctx.db.get(runId);
    if (!run || run.businessId !== businessId) fail("NOT_FOUND", "This run no longer exists.");
    const steps = await ctx.db.query("automationRunSteps").withIndex("by_run", q => q.eq("runId", runId)).take(250);
    return { run, steps };
  },
});

/** The system gallery (Appendix A). */
export const templates = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    await requireMember(ctx, businessId);
    return SYSTEM_AUTOMATIONS.map(item => ({ ...item, steps: item.graph.nodes.length }));
  },
});

/**
 * Dry run of the draft graph (§7.6 testing): follows branches using `answers` (block id → reply),
 * renders messages for `contactId` (or sample values) and sends nothing.
 */
export const simulate = query({
  args: { businessId: v.id("businesses"), automationId: v.id("automations"), contactId: v.optional(v.id("contacts")), answers: v.optional(v.record(v.string(), v.string())) },
  handler: async (ctx, { businessId, automationId, contactId, answers = {} }) => {
    const { business } = await requireMember(ctx, businessId);
    const automation = await load(ctx, businessId, automationId);
    const graph = automation.graph as Graph;
    const contact = contactId ? await ctx.db.get(contactId) : null;
    if (contact && contact.businessId !== businessId) fail("NOT_FOUND", "This contact no longer exists.");
    const vars = contact ? await resolveVariables(ctx, { business, contact }) : { first_name: "Ama", business_name: business.name, city: business.city };
    const context: Record<string, string> = {};
    const path: Array<{ nodeId: string; type: string; outcome: string; message?: string }> = [];
    let nodeId: string | null = triggerNode(graph)?.id ?? null;
    for (let index = 0; nodeId && index < 100; index++) {
      const node = graph.nodes.find(item => item.id === nodeId);
      if (!node) break;
      const c = node.config ?? {};
      const text = (value: unknown) => renderMessage(String(value ?? ""), { ...vars, ...context });
      let branch = "default";
      let outcome = "continue";
      let message: string | undefined;
      if (node.type === "stop") { path.push({ nodeId: node.id, type: node.type, outcome: "end" }); break; }
      if (node.type === "wait") outcome = c.untilTime ? `wait until ${c.untilTime}` : `wait ${Math.round(waitMs(c) / 60000)} min`;
      if (node.type === "send_whatsapp" || node.type === "send_sms") { message = c.templateId ? "(approved template)" : text(c.body); outcome = "send"; }
      if (node.type === "ask_question") {
        message = text(c.body);
        const answer = answers[node.id];
        if (answer === undefined) { branch = "timeout"; outcome = "no reply (timeout)"; }
        else {
          context[String(c.saveAs ?? "answer")] = answer;
          const choices = Array.isArray(c.choices) ? (c.choices as unknown[]).map(String) : [];
          branch = c.expects === "choice" && choices.length ? matchChoice(answer, choices) ?? "timeout" : "reply";
          outcome = `reply “${answer}” → ${branch}`;
        }
      }
      if (node.type === "condition") {
        const yes = c.rules ? (contact ? await evaluateContact(ctx, contact, c.rules as never) : true)
          : c.replyContains ? Object.values(answers).some(answer => answer.toLowerCase().includes(String(c.replyContains).toLowerCase()))
            : compareContext(context[String(c.contextKey)], String(c.op), c.value);
        branch = yes ? "yes" : "no";
        outcome = branch;
      }
      path.push({ nodeId: node.id, type: node.type, outcome, message });
      nodeId = nextNodeId(graph, node.id, branch);
    }
    return { path };
  },
});
