import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { patchContact, setTags } from "../core/contacts";
import { bumpEntityStat, recordEvent, type EventInput } from "../core/events";
import { assignConversationTo, autoAssignConversation, notifyTeam } from "../core/hooks";
import type { Actor } from "../core/tenancy";
import { isAppError } from "../lib/errors";
import { renderMessage } from "../lib/render";
import { addDays, dayKey, isDayKey, isWithinSendWindow, MINUTE, nextSendWindowStart, parseClock, SECOND, zonedTimeToEpoch } from "../lib/time";
import { enqueueMessage, readMessagingSettings, resolveVariables } from "../messaging/lib";
import { recordConversion } from "../inbox/lib";
import { evaluateContact } from "../segments/lib";
import { createTask } from "../tasks/lib";
import type { FieldValue, Purpose } from "../schema/_shared";
import {
  compareContext, matchChoice, MAX_STEPS_PER_RUN, nextNodeId, NODES_PER_INVOCATION, triggerNode, waitMs,
  type Graph, type GraphNode, type TriggerType,
} from "./graph";

// Spec §7.6 runtime. Runs execute the graph snapshot of their automationVersion; waits use the
// scheduler with a per-run wakeToken so stale wake-ups do nothing (K11).

type Ctx = QueryCtx | MutationCtx;
type Run = Doc<"automationRuns">;
type Automation = Doc<"automations">;

export const OPEN_RUN_STATUSES = ["running", "waiting_time", "waiting_reply"] as const;
const TERMINAL = new Set(["completed", "stopped", "failed"]);
const TEST_WAIT_MS = 5 * SECOND;
const TEST_QUESTION_TIMEOUT_MS = 10 * MINUTE;
const AUTOMATION: Actor = { type: "automation" };

/** Categories whose messages are service messages (the customer expects them); everything else is marketing. */
const SERVICE_CATEGORIES = new Set(["lead_capture", "enquiry_follow_up", "appointment_reminder", "payment_reminder", "post_service"]);

export function automationPurpose(automation: Pick<Automation, "category">, node?: GraphNode): Purpose {
  const override = node?.config.purpose;
  if (override === "marketing" || override === "service") return override;
  return SERVICE_CATEGORIES.has(automation.category) ? "service" : "marketing";
}

export async function saveSnapshot(ctx: MutationCtx, automation: Automation, version: number, graph: Graph) {
  const existing = await ctx.db.query("automationVersions").withIndex("by_automation_version", q => q.eq("automationId", automation._id).eq("version", version)).first();
  if (!existing) await ctx.db.insert("automationVersions", { businessId: automation.businessId, automationId: automation._id, version, graph, createdAt: Date.now() });
}

export async function graphForVersion(ctx: Ctx, automation: Automation, version: number): Promise<Graph | null> {
  const row = await ctx.db.query("automationVersions").withIndex("by_automation_version", q => q.eq("automationId", automation._id).eq("version", version)).first();
  return (row?.graph as Graph | undefined) ?? (automation.publishedVersion === version ? automation.publishedGraph as Graph : null) ?? null;
}

async function openRuns(ctx: Ctx, field: "automation" | "contact", id: Id<"automations"> | Id<"contacts">, take = 50) {
  const rows: Run[] = [];
  for (const status of OPEN_RUN_STATUSES) {
    rows.push(...(field === "automation"
      ? await ctx.db.query("automationRuns").withIndex("by_automation_status", q => q.eq("automationId", id as Id<"automations">).eq("status", status)).take(take)
      : await ctx.db.query("automationRuns").withIndex("by_contact_status", q => q.eq("contactId", id as Id<"contacts">).eq("status", status)).take(take)));
  }
  return rows;
}

/** Whether the contact may enter: never more than one open run per automation and contact; `never` also blocks a second run ever. */
async function mayEnter(ctx: Ctx, automation: Automation, contactId: Id<"contacts">, isTest: boolean) {
  const previous = await ctx.db.query("automationRuns").withIndex("by_automation_contact", q => q.eq("automationId", automation._id).eq("contactId", contactId)).take(50);
  const relevant = previous.filter(run => run.isTest === isTest);
  if (relevant.some(run => !TERMINAL.has(run.status))) return false;
  if (!isTest && automation.settings.reentry === "never" && relevant.length > 0) return false;
  return true;
}

/** The contact must be messageable for the purpose of the automation's messages (§7.6 matchTriggers). */
async function messageable(ctx: Ctx, automation: Automation, contact: Doc<"contacts">) {
  if (contact.deletedAt !== undefined || contact.consent.status === "do_not_message") return false;
  if (contact.optOut.whatsapp !== undefined && contact.optOut.sms !== undefined) return false;
  if (automationPurpose(automation) === "service") return true;
  const settings = await readMessagingSettings(ctx, automation.businessId);
  return contact.consent.status === "granted" || (contact.consent.status === "service_only" && !settings.consent.marketingRequiresExplicitConsent);
}

/**
 * Starts a run on a graph version (published by default). Returns null when the contact can't
 * enter (re-entry rules, consent, deleted contact) or there is no published graph.
 */
export async function startRun(ctx: MutationCtx, args: {
  automation: Automation; contactId: Id<"contacts">; conversationId?: Id<"conversations">; isTest?: boolean; version?: number;
  context?: Record<string, FieldValue>;
}): Promise<Id<"automationRuns"> | null> {
  const { automation } = args;
  const isTest = !!args.isTest;
  const version = args.version ?? automation.publishedVersion;
  if (version === undefined) return null;
  const graph = await graphForVersion(ctx, automation, version);
  const trigger = graph && triggerNode(graph);
  if (!graph || !trigger) return null;
  const contact = await ctx.db.get(args.contactId);
  if (!contact || contact.businessId !== automation.businessId || contact.deletedAt !== undefined) return null;
  if (!(await mayEnter(ctx, automation, contact._id, isTest))) return null;
  if (!isTest && !(await messageable(ctx, automation, contact))) return null;
  const conversation = args.conversationId ? await ctx.db.get(args.conversationId)
    : await ctx.db.query("conversations").withIndex("by_business_contact", q => q.eq("businessId", automation.businessId).eq("contactId", contact._id)).first();
  const now = Date.now();
  const runId = await ctx.db.insert("automationRuns", {
    businessId: automation.businessId, automationId: automation._id, automationVersion: version, contactId: contact._id,
    conversationId: conversation?._id, status: "running", currentNodeId: trigger.id, wakeToken: 0, context: args.context ?? {},
    isTest, steps: 0, startedAt: now, updatedAt: now,
  });
  if (conversation && !isTest) await ctx.db.patch(conversation._id, { activeAutomationRunId: runId });
  if (now - (automation.lastRunAt ?? 0) > MINUTE) await ctx.db.patch(automation._id, { lastRunAt: now });
  if (!isTest) {
    await bumpEntityStat(ctx, { businessId: automation.businessId, entityType: "automation", entityId: automation._id, counts: { entered: 1 } });
    await recordEvent(ctx, {
      businessId: automation.businessId, type: "automation.entered", at: now, summary: `${contact.firstName ?? "A contact"} entered “${automation.name}”.`,
      contactId: contact._id, conversationId: conversation?._id, automationId: automation._id, channel: conversation?.lastChannel,
    });
  }
  await ctx.scheduler.runAfter(0, internal.automations.internal.step, { runId, wakeToken: 0 });
  return runId;
}

type Trigger = { type: TriggerType; accept: (config: Record<string, unknown>) => boolean | Promise<boolean> };

/** Event → candidate trigger types with their config filters (§7.6 trigger table). */
async function triggersFor(ctx: MutationCtx, event: EventInput): Promise<Trigger[]> {
  const meta = event.metadata ?? {};
  const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
  switch (event.type) {
    case "message.inbound": {
      if (meta.resumedRun) return [];
      const message = event.messageId ? await ctx.db.get(event.messageId) : null;
      const body = message?.body.toLowerCase() ?? "";
      const triggers: Trigger[] = [{
        type: "inbound_message",
        accept: config => (!config.channel || config.channel === event.channel) && (!config.firstMessageOnly || meta.firstInbound === true)
          && (!config.keywordContains || body.includes(String(config.keywordContains).toLowerCase())),
      }];
      if (event.captureLinkId) {
        const link = await ctx.db.get(event.captureLinkId);
        triggers.push({ type: "capture_link", accept: config => (!list(config.linkIds).length || list(config.linkIds).includes(event.captureLinkId!)) && (!config.kind || config.kind === link?.kind) });
      }
      if (meta.isReply && event.campaignId) triggers.push({ type: "campaign_reply", accept: config => !config.campaignId || config.campaignId === event.campaignId });
      return triggers;
    }
    case "contact.created": return [{ type: "contact_created", accept: config => !list(config.sources).length || list(config.sources).includes(event.source ?? "") }];
    case "conversation.closed": return [{ type: "conversation_closed", accept: () => true }];
    case "conversion.recorded": return [{ type: "conversion_recorded", accept: config => !config.conversionType || config.conversionType === meta.conversionType }];
    default: return [];
  }
}

/** Called by recordEvent: starts runs of active automations whose trigger matches the event. */
export async function matchTriggers(ctx: MutationCtx, event: EventInput): Promise<number> {
  if (!event.contactId) return 0;
  let started = 0;
  for (const trigger of await triggersFor(ctx, event)) {
    const automations = await ctx.db.query("automations").withIndex("by_trigger", q => q.eq("businessId", event.businessId).eq("status", "active").eq("triggerType", trigger.type)).take(50);
    for (const automation of automations) {
      if (automation._id === event.automationId) continue; // never re-trigger itself
      if (!(await trigger.accept((automation.triggerConfig ?? {}) as Record<string, unknown>))) continue;
      if (await startRun(ctx, { automation, contactId: event.contactId, conversationId: event.conversationId })) started++;
    }
  }
  return started;
}

/** `tag_added` (from setTags; tags added by automations don't trigger, to avoid loops). */
export async function matchTagAdded(ctx: MutationCtx, businessId: Id<"businesses">, contactId: Id<"contacts">, tagIds: Id<"tags">[]) {
  if (tagIds.length === 0) return;
  const automations = await ctx.db.query("automations").withIndex("by_trigger", q => q.eq("businessId", businessId).eq("status", "active").eq("triggerType", "tag_added")).take(50);
  for (const automation of automations) {
    const tagId = (automation.triggerConfig as { tagId?: string } | undefined)?.tagId;
    if (tagId && tagIds.includes(tagId as Id<"tags">)) await startRun(ctx, { automation, contactId });
  }
}

/**
 * Inbound reply routing (§7.6): the newest run waiting for this contact's reply stores the answer
 * and continues on the matching branch. Returns true when a run consumed the message.
 */
export async function routeReply(ctx: MutationCtx, args: { contactId: Id<"contacts">; body: string }): Promise<boolean> {
  const waiting = await ctx.db.query("automationRuns").withIndex("by_contact_status", q => q.eq("contactId", args.contactId).eq("status", "waiting_reply")).order("desc").first();
  if (!waiting) return false;
  const automation = await ctx.db.get(waiting.automationId);
  const graph = automation && await graphForVersion(ctx, automation, waiting.automationVersion);
  const node = graph?.nodes.find(item => item.id === waiting.currentNodeId);
  if (!graph || !node || node.type !== "ask_question") return false;
  const answer = args.body.trim().slice(0, 500);
  const choices = Array.isArray(node.config.choices) ? (node.config.choices as unknown[]).map(String) : [];
  let branch = "reply";
  if (node.config.expects === "choice" && choices.length) {
    const choice = matchChoice(answer, choices);
    if (!choice) return nextNodeId(graph, node.id, "reply") === null; // unmatched: keep waiting (the reply is consumed)
    branch = choice;
  }
  const saveAs = String(node.config.saveAs ?? "answer");
  const wakeToken = waiting.wakeToken + 1;
  await ctx.db.patch(waiting._id, { context: { ...waiting.context, [saveAs]: answer }, wakeToken, updatedAt: Date.now() });
  await ctx.scheduler.runAfter(0, internal.automations.internal.step, { runId: waiting._id, wakeToken, resume: { branch } });
  return true;
}

/** Ends a run (completed / stopped / failed) and clears it from the conversation. */
export async function finishRun(ctx: MutationCtx, run: Run, status: "completed" | "stopped" | "failed", reason: string, nodeId = run.currentNodeId) {
  const now = Date.now();
  await ctx.db.patch(run._id, { status, endReason: reason, endedAt: now, updatedAt: now, waitUntil: undefined });
  if (run.conversationId) {
    const conversation = await ctx.db.get(run.conversationId);
    if (conversation?.activeAutomationRunId === run._id) await ctx.db.patch(conversation._id, { activeAutomationRunId: undefined });
  }
  if (run.isTest) return;
  const automation = await ctx.db.get(run.automationId);
  if (!automation) return;
  if (status === "completed") {
    await bumpEntityStat(ctx, { businessId: run.businessId, entityType: "automation", entityId: automation._id, counts: { completed: 1 } });
    const conversation = run.conversationId ? await ctx.db.get(run.conversationId) : null;
    await recordEvent(ctx, { businessId: run.businessId, type: "automation.completed", channel: conversation?.lastChannel, at: now, summary: `A run of “${automation.name}” finished.`, contactId: run.contactId, conversationId: run.conversationId, automationId: automation._id });
  } else {
    await bumpEntityStat(ctx, { businessId: run.businessId, entityType: "automation", entityId: automation._id,
      counts: { ["node_dropoff:" + nodeId]: 1, ...(status === "failed" ? { failed: 1 } : {}) } });
  }
}

/** Stops every open run of a contact (agent replied, opted out…). Returns how many were stopped. */
export async function stopRunsForContact(ctx: MutationCtx, contactId: Id<"contacts">, reason: string) {
  const runs = await openRuns(ctx, "contact", contactId);
  for (const run of runs) await finishRun(ctx, run, "stopped", reason);
  return runs.length;
}

/**
 * For B's Inbox `sendMessage`: when `pauseAutomationOnAgentReply` is on, an agent reply stops the
 * conversation's active automation runs (§7.2, §7.6 stop rules).
 */
export async function pauseRunsOnAgentReply(ctx: MutationCtx, conversationId: Id<"conversations">) {
  const conversation = await ctx.db.get(conversationId);
  if (!conversation) return 0;
  const settings = await readMessagingSettings(ctx, conversation.businessId);
  if (!settings.messaging.pauseAutomationOnAgentReply) return 0;
  return stopRunsForContact(ctx, conversation.contactId, "agent_replied");
}

export async function stopRunsForAutomation(ctx: MutationCtx, automationId: Id<"automations">, reason: string) {
  const runs = await openRuns(ctx, "automation", automationId, 200);
  for (const run of runs) await finishRun(ctx, run, "stopped", reason);
  return runs.length;
}

type Outcome =
  | { kind: "next"; branch?: string; detail?: string }
  | { kind: "wait"; until: number; status: "waiting_time" | "waiting_reply"; detail?: string; timeoutBranch?: boolean }
  | { kind: "end"; status: "completed" | "stopped" | "failed"; reason: string; detail?: string };

type Execution = { run: Run; automation: Automation; business: Doc<"businesses">; contact: Doc<"contacts">; context: Record<string, FieldValue>; now: number };

function textVars(context: Record<string, FieldValue>) {
  return Object.fromEntries(Object.entries(context).map(([key, value]) => [key, value === null ? "" : String(value)]));
}

async function render(ctx: MutationCtx, exec: Execution, text: string) {
  const vars = { ...(await resolveVariables(ctx, { business: exec.business, contact: exec.contact })), ...textVars(exec.context) };
  return renderMessage(text, vars);
}

function untilTime(exec: Execution, clock: string) {
  const minutes = parseClock(clock);
  const today = dayKey(exec.now, exec.business.timezone);
  const candidate = zonedTimeToEpoch(today, minutes, exec.business.timezone);
  return candidate > exec.now ? candidate : zonedTimeToEpoch(addDays(today, 1), minutes, exec.business.timezone);
}

async function send(ctx: MutationCtx, exec: Execution, node: GraphNode, channel: "whatsapp" | "sms", body: string | undefined): Promise<{ ok: true; deferredUntil?: number } | { ok: false; reason: string }> {
  const templateId = typeof node.config.templateId === "string" && node.config.templateId ? node.config.templateId as Id<"templates"> : undefined;
  const result = await enqueueMessage(ctx, {
    businessId: exec.business._id, contactId: exec.contact._id, channel, body: templateId ? undefined : body,
    templateId, templateVars: textVars(exec.context), purpose: automationPurpose(exec.automation, node), isTest: exec.run.isTest,
    // Test runs aren't attributed to the automation, so its stats and reports stay clean.
    source: exec.run.isTest ? { type: "system" } : { type: "automation", automationId: exec.automation._id, automationRunId: exec.run._id },
  });
  return result.ok ? { ok: true, deferredUntil: result.deferredUntil } : { ok: false, reason: result.reason };
}

/** Runs one block. Never throws for business reasons: unavailable actions are logged and the run continues. */
async function execute(ctx: MutationCtx, exec: Execution, node: GraphNode): Promise<Outcome> {
  const c = node.config ?? {};
  const { run, business, contact } = exec;
  switch (node.type) {
    case "trigger": return { kind: "next" };
    case "stop": return { kind: "end", status: "completed", reason: "stop_block" };
    case "wait": {
      const until = run.isTest ? exec.now + TEST_WAIT_MS : typeof c.untilTime === "string" && c.untilTime ? untilTime(exec, c.untilTime) : exec.now + waitMs(c);
      return { kind: "wait", status: "waiting_time", until, detail: new Date(until).toISOString() };
    }
    case "condition": {
      let yes: boolean;
      if (c.rules) yes = await evaluateContact(ctx, contact, c.rules as never, exec.now);
      else if (typeof c.replyContains === "string" && c.replyContains) {
        const recent = run.conversationId ? await ctx.db.query("messages").withIndex("by_conversation", q => q.eq("conversationId", run.conversationId!)).order("desc").take(20) : [];
        const lastInbound = recent.find(message => message.direction === "inbound");
        yes = !!lastInbound && lastInbound.body.toLowerCase().includes(c.replyContains.toLowerCase());
      } else yes = compareContext(exec.context[String(c.contextKey)], String(c.op), c.value);
      return { kind: "next", branch: yes ? "yes" : "no", detail: yes ? "yes" : "no" };
    }
    case "send_whatsapp":
    case "send_sms": {
      const channel = node.type === "send_sms" ? "sms" : "whatsapp";
      const result = await send(ctx, exec, node, channel, typeof c.body === "string" ? c.body : undefined);
      if (!result.ok) {
        if (result.reason === "opted_out") return { kind: "end", status: "stopped", reason: "opted_out", detail: "Contact opted out" };
        return { kind: "next", detail: `Not sent: ${result.reason}` };
      }
      // Quiet hours: the message waits for the send window, and so does the run.
      if (result.deferredUntil && result.deferredUntil > exec.now) return { kind: "wait", status: "waiting_time", until: result.deferredUntil, detail: "Sent at the next send window" };
      return { kind: "next", detail: "Sent" };
    }
    case "ask_question": {
      const channel = c.channel === "sms" ? "sms" : "whatsapp";
      const result = await send(ctx, exec, node, channel, String(c.body ?? ""));
      if (!result.ok) {
        if (result.reason === "opted_out") return { kind: "end", status: "stopped", reason: "opted_out", detail: "Contact opted out" };
        return { kind: "next", branch: "timeout", detail: `Question not sent: ${result.reason}` };
      }
      const timeout = run.isTest ? Math.min(Number(c.timeoutMinutes) * MINUTE, TEST_QUESTION_TIMEOUT_MS) : Number(c.timeoutMinutes) * MINUTE;
      const sentAt = Math.max(exec.now, result.deferredUntil ?? 0);
      return { kind: "wait", status: "waiting_reply", until: sentAt + timeout, timeoutBranch: true, detail: "Waiting for a reply" };
    }
    case "tag_contact": {
      try {
        await setTags(ctx, { businessId: business._id, contactIds: [contact._id], add: (c.add ?? []) as Id<"tags">[], remove: (c.remove ?? []) as Id<"tags">[], actor: AUTOMATION });
        return { kind: "next", detail: "Tags updated" };
      } catch (error) {
        if (!isAppError(error)) throw error;
        return { kind: "next", detail: `Skipped: ${error.data.message}` };
      }
    }
    case "update_contact": {
      const field = String(c.field ?? "");
      const raw = typeof c.fromContext === "string" && c.fromContext ? exec.context[c.fromContext] : c.value;
      const value = typeof raw === "string" ? await render(ctx, exec, raw) : raw;
      try {
        if (field.startsWith("custom.")) {
          await patchContact(ctx, contact._id, { customFields: { ...contact.customFields, [field.slice(7)]: (value ?? null) as FieldValue } }, AUTOMATION);
        } else {
          await patchContact(ctx, contact._id, { [field]: value === null || value === "" ? undefined : value } as never, AUTOMATION);
        }
        return { kind: "next", detail: `Updated ${field}` };
      } catch (error) {
        if (!isAppError(error)) throw error;
        return { kind: "next", detail: `Skipped: ${error.data.message}` };
      }
    }
    case "assign_conversation": {
      if (!run.conversationId) return { kind: "next", detail: "Skipped: no conversation" };
      if (c.userId === "auto") await autoAssignConversation(ctx, { conversationId: run.conversationId, actor: AUTOMATION });
      else await assignConversationTo(ctx, { conversationId: run.conversationId, userId: String(c.userId), actor: AUTOMATION });
      return { kind: "next", detail: "Assignment requested" };
    }
    case "create_task": {
      const conversation = run.conversationId ? await ctx.db.get(run.conversationId) : null;
      const assignee = c.assignee === "conversation_assignee" ? conversation?.assigneeUserId ?? business.ownerUserId : String(c.assignee);
      try {
        await createTask(ctx, {
          businessId: business._id, type: "follow_up", title: (await render(ctx, exec, String(c.title ?? "Follow up"))).slice(0, 200),
          dueAt: exec.now + Math.max(0, Number(c.dueInMinutes) || 0) * MINUTE, assigneeUserId: assignee,
          contactId: contact._id, conversationId: conversation?._id, createdBy: "automation",
        });
        return { kind: "next", detail: "Task created" };
      } catch (error) {
        if (!isAppError(error)) throw error;
        return { kind: "next", detail: `Skipped: ${error.data.message}` };
      }
    }
    case "notify_team": {
      if (run.isTest) return { kind: "next", detail: "Notification skipped in test runs" };
      const to = (c.to ?? {}) as { userIds?: string[]; permission?: "inbox.manage" | "campaigns.manage" };
      await notifyTeam(ctx, {
        businessId: business._id, to, type: "follow_up_due", title: (await render(ctx, exec, String(c.message ?? ""))).slice(0, 160),
        href: run.conversationId ? `/dashboard/inbox/${run.conversationId}` : `/dashboard/contacts/${contact._id}`, severity: "info",
      });
      return { kind: "next", detail: "Team notified" };
    }
    case "mark_converted": {
      if (run.isTest) return { kind: "next", detail: "Conversion skipped in test runs" };
      try {
        await recordConversion(ctx, {
          businessId: business._id, contactId: contact._id, conversationId: run.conversationId, type: c.type as Doc<"conversions">["type"],
          valueMinor: typeof c.valueMinor === "number" ? c.valueMinor : undefined, actor: AUTOMATION,
        });
        return { kind: "next", detail: "Conversion recorded" };
      } catch (error) {
        if (!isAppError(error)) throw error;
        return { kind: "next", detail: `Skipped: ${error.data.message}` };
      }
    }
    default: return { kind: "end", status: "failed", reason: "unknown_block", detail: node.type };
  }
}

async function logStep(ctx: MutationCtx, run: Run, node: GraphNode, outcome: string, detail?: string) {
  await ctx.db.insert("automationRunSteps", { runId: run._id, nodeId: node.id, nodeType: node.type, outcome, detail, at: Date.now() });
  if (!run.isTest) await bumpEntityStat(ctx, { businessId: run.businessId, entityType: "automation", entityId: run.automationId, counts: { [`node:${node.id}`]: 1 } });
}

/**
 * Executes a run from its current position: at most NODES_PER_INVOCATION blocks per call and
 * MAX_STEPS_PER_RUN overall. A stale wakeToken or a finished run does nothing.
 */
export async function runStep(ctx: MutationCtx, args: { runId: Id<"automationRuns">; wakeToken: number; resume?: { branch: string } }) {
  const run = await ctx.db.get(args.runId);
  if (!run || TERMINAL.has(run.status) || run.wakeToken !== args.wakeToken) return;
  const automation = await ctx.db.get(run.automationId);
  const business = await ctx.db.get(run.businessId);
  const contact = await ctx.db.get(run.contactId);
  const graph = automation && await graphForVersion(ctx, automation, run.automationVersion);
  if (!automation || !business || !graph) return finishRun(ctx, run, "failed", "automation_unavailable");
  if (business.deletionRequestedAt !== undefined) return finishRun(ctx, run, "stopped", "workspace_read_only");
  if (!contact || contact.deletedAt !== undefined) return finishRun(ctx, run, "stopped", "contact_deleted");
  if (!run.isTest && automation.status === "archived") return finishRun(ctx, run, "stopped", "automation_archived");
  // A run can start before the contact has a conversation (e.g. enrolled, then messaged): link it when it exists.
  if (!run.conversationId) {
    const conversation = await ctx.db.query("conversations").withIndex("by_business_contact", q => q.eq("businessId", run.businessId).eq("contactId", run.contactId)).first();
    if (conversation) {
      await ctx.db.patch(run._id, { conversationId: conversation._id });
      run.conversationId = conversation._id;
      if (!run.isTest && !conversation.activeAutomationRunId) await ctx.db.patch(conversation._id, { activeAutomationRunId: run._id });
    }
  }

  let nodeId: string | null = run.currentNodeId;
  if (run.status === "waiting_time") nodeId = nextNodeId(graph, run.currentNodeId, "default");
  if (run.status === "waiting_reply") nodeId = nextNodeId(graph, run.currentNodeId, args.resume?.branch ?? "timeout");
  const exec: Execution = { run, automation, business, contact, context: { ...run.context }, now: Date.now() };
  let steps = run.steps;
  for (let index = 0; index < NODES_PER_INVOCATION; index++) {
    if (!nodeId) return finish(ctx, run, exec, steps, "completed", "end_of_flow");
    if (steps >= MAX_STEPS_PER_RUN) return finish(ctx, run, exec, steps, "failed", "too_many_steps", nodeId);
    const node = graph.nodes.find(item => item.id === nodeId)
    if (!node) return finish(ctx, run, exec, steps, "failed", "missing_block", nodeId);
    steps++;
    const outcome = await execute(ctx, exec, node);
    if (outcome.kind === "end") {
      await logStep(ctx, run, node, outcome.status === "completed" ? "completed" : outcome.reason, outcome.detail);
      return finish(ctx, run, exec, steps, outcome.status, outcome.reason, node.id);
    }
    if (outcome.kind === "wait") {
      await logStep(ctx, run, node, outcome.status, outcome.detail);
      const wakeToken = run.wakeToken + 1;
      await ctx.db.patch(run._id, { status: outcome.status, currentNodeId: node.id, wakeToken, waitUntil: outcome.until, context: exec.context, steps, updatedAt: exec.now });
      await ctx.scheduler.runAt(outcome.until, internal.automations.internal.step, { runId: run._id, wakeToken, ...(outcome.timeoutBranch ? { resume: { branch: "timeout" } } : {}) });
      return;
    }
    await logStep(ctx, run, node, outcome.branch ?? "done", outcome.detail);
    nodeId = nextNodeId(graph, node.id, outcome.branch ?? "default");
  }
  // Budget for this invocation used up: continue in a new transaction from the next block.
  await ctx.db.patch(run._id, { status: "running", currentNodeId: nodeId ?? run.currentNodeId, context: exec.context, steps, updatedAt: exec.now });
  if (!nodeId) return finish(ctx, run, exec, steps, "completed", "end_of_flow");
  await ctx.scheduler.runAfter(0, internal.automations.internal.step, { runId: run._id, wakeToken: run.wakeToken });
}

async function finish(ctx: MutationCtx, run: Run, exec: Execution, steps: number, status: "completed" | "stopped" | "failed", reason: string, nodeId?: string) {
  await ctx.db.patch(run._id, { context: exec.context, steps });
  await finishRun(ctx, { ...run, context: exec.context, steps }, status, reason, nodeId);
}

/** Scheduled triggers (§7.6): whether `contact` crosses the automation's inactivity / date threshold on `day` (business time zone). */
export function scheduledTriggerMatches(config: Record<string, unknown>, contact: Doc<"contacts">, day: string, timeZone: string): boolean {
  if (contact.deletedAt !== undefined) return false;
  if (config.type === "inactivity") {
    const basis = config.basis === "lastVisitAt" ? contact.lastVisitAt : contact.lastInteractionAt;
    const days = Number(config.days);
    return basis !== undefined && Number.isInteger(days) && addDays(dayKey(basis, timeZone), days) === day;
  }
  if (config.type === "date_field") {
    const offset = Number(config.offsetDays) || 0;
    const target = addDays(day, -offset); // the field's date that fires today
    const field = String(config.field ?? "");
    if (field === "birthday") {
      if (!contact.birthday) return false;
      // 29 February birthdays fire on 28 February in non-leap years.
      const leapBirthdayToday = contact.birthday === "02-29" && target.slice(5) === "02-28" && !isDayKey(`${target.slice(0, 4)}-02-29`);
      return contact.birthday === target.slice(5) || leapBirthdayToday;
    }
    if (field.startsWith("custom.")) {
      const raw = contact.customFields[field.slice(7)];
      const value = typeof raw === "number" ? dayKey(raw, timeZone) : typeof raw === "string" ? raw.slice(0, 10) : null;
      return value === target;
    }
  }
  return false;
}

/** Whether the send window is open now (exposed for the UI's quiet-hours notes). */
export async function sendWindowOpen(ctx: Ctx, business: Doc<"businesses">, now = Date.now()) {
  const { messaging } = await readMessagingSettings(ctx, business._id);
  if (!messaging.quietHoursEnabled) return { open: true, next: now };
  const window = { start: messaging.sendWindowStart, end: messaging.sendWindowEnd };
  return { open: isWithinSendWindow(now, window, business.timezone), next: nextSendWindowStart(now, window, business.timezone) };
}
