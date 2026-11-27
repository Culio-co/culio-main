import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import { compareContext, linearGraph, matchChoice, validateGraph, type Graph } from "../convex/automations/graph";
import { pauseRunsOnAgentReply, scheduledTriggerMatches } from "../convex/automations/lib";
import { SYSTEM_AUTOMATIONS } from "../convex/automations/system";
import { optOutContact, upsertContactByPhone, type ContactInput } from "../convex/core/contacts";
import { getOrCreateConversation } from "../convex/core/conversations";
import { readEntityStats } from "../convex/core/events";
import type { Actor } from "../convex/core/tenancy";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex, type TestConvex, type TestUser } from "./helpers/workspace";

const NOON_ACCRA = Date.parse("2026-11-25T12:00:00Z");
const DAY = 86_400_000;
const system: Actor = { type: "system" };

beforeEach(() => {
  vi.useFakeTimers({ now: NOON_ACCRA });
  vi.spyOn(Math, "random").mockReturnValue(0.99); // demo: delivered, no read, no simulated replies
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function setup() {
  const t = setupConvex();
  const owner = await createUser(t, "owner@example.com");
  const ws = await createWorkspace(t, owner);
  return { t, owner, ...ws };
}

async function contact(t: TestConvex, businessId: Id<"businesses">, defaults: Partial<ContactInput> = {}, phone = "0241234567") {
  return (await t.run(ctx => upsertContactByPhone(ctx, { businessId, phone, source: "manual", actor: system, defaults: { firstName: "Ama", consent: { status: "granted" }, ...defaults } }))).contactId;
}

/** Inserts an active automation with a published snapshot (bypassing plan limits, which have their own tests). */
async function activeAutomation(t: TestConvex, businessId: Id<"businesses">, createdBy: string, graph: Graph, options: { category?: string; reentry?: Doc<"automations">["settings"]["reentry"]; name?: string } = {}) {
  return t.run(async ctx => {
    const trigger = graph.nodes.find(node => node.type === "trigger")!;
    const { type, ...triggerConfig } = trigger.config as { type: string };
    const now = Date.now();
    const id = await ctx.db.insert("automations", {
      businessId, name: options.name ?? "Flow", category: options.category ?? "lead_capture", status: "active", triggerType: type, triggerConfig,
      graph, publishedGraph: graph, version: 1, publishedVersion: 1, settings: { reentry: options.reentry ?? "after_completion", respectQuietHours: true },
      createdBy, createdAt: now, updatedAt: now,
    });
    await ctx.db.insert("automationVersions", { businessId, automationId: id, version: 1, graph, createdAt: now });
    return id;
  });
}

const settle = async (t: TestConvex, rounds = 8) => {
  for (let i = 0; i < rounds; i++) {
    vi.advanceTimersByTime(1);
    await t.finishInProgressScheduledFunctions();
  }
};
const advance = async (t: TestConvex, ms: number) => {
  vi.advanceTimersByTime(ms);
  await t.finishInProgressScheduledFunctions();
  await settle(t);
};
const runsOf = (t: TestConvex, automationId: Id<"automations">) =>
  t.run(async ctx => (await ctx.db.query("automationRuns").collect()).filter(run => run.automationId === automationId));
const stepsOf = (t: TestConvex, runId: Id<"automationRuns">) =>
  t.run(ctx => ctx.db.query("automationRunSteps").withIndex("by_run", q => q.eq("runId", runId)).collect());
const outbound = (t: TestConvex) => t.run(async ctx => (await ctx.db.query("messages").collect()).filter(message => message.direction === "outbound"));
const enrol = (t: TestConvex, owner: TestUser, businessId: Id<"businesses">, automationId: Id<"automations">, contactIds: Id<"contacts">[]) =>
  owner.as.mutation(api.automations.mutations.enrol, { businessId, automationId, contactIds });

describe("graph model", () => {
  test("validation: trigger, branches, config, cycles and references between blocks", () => {
    const ok = linearGraph([{ id: "t", type: "trigger", config: { type: "manual" } }, { id: "s", type: "send_sms", config: { body: "Hi" } }, { id: "e", type: "stop" }]);
    expect(validateGraph(ok)).toEqual([]);
    const messages = (graph: Graph) => validateGraph(graph).map(issue => issue.message);
    expect(messages({ nodes: [], edges: [] })).toContain("An automation needs exactly one trigger.");
    expect(messages(linearGraph([{ id: "t", type: "trigger", config: { type: "manual" } }, { id: "s", type: "send_sms", config: {} }])))
      .toEqual(expect.arrayContaining(["Write the SMS.", "Connect this block to the next step (or a Stop block)."]));
    expect(messages(linearGraph([{ id: "t", type: "trigger", config: { type: "manual" } }, { id: "c", type: "condition", config: { contextKey: "x", op: "is_set" }, next: { yes: "e" } }, { id: "e", type: "stop" }])))
      .toContain("Connect the “no” branch.");
    const loop = linearGraph([
      { id: "t", type: "trigger", config: { type: "manual" } },
      { id: "a", type: "tag_contact", config: { add: ["x"] } },
      { id: "b", type: "tag_contact", config: { remove: ["x"] }, next: { default: "a" } },
    ]);
    expect(messages(loop)).toContain("A loop needs a Wait or a question in it.");
    const waitingLoop = linearGraph([
      { id: "t", type: "trigger", config: { type: "manual" } },
      { id: "w", type: "wait", config: { amount: 1, unit: "days" } },
      { id: "b", type: "send_sms", config: { body: "Hi" }, next: { default: "w" } },
    ]);
    expect(messages(waitingLoop)).toEqual([]);
    expect(messages(linearGraph([{ id: "t", type: "trigger", config: { type: "inactivity" } }, { id: "e", type: "stop" }]))).toContain("Enter how many days of inactivity start this automation.");
    expect(messages(linearGraph([{ id: "t", type: "trigger", config: { type: "manual" } }, { id: "q", type: "ask_question", config: { channel: "sms", body: "?", saveAs: "x y", timeoutMinutes: 5 }, next: { reply: "e", timeout: "e" } }, { id: "e", type: "stop" }])))
      .toContain("Name where the answer is saved (letters, numbers, underscores).");
  });

  test("every system automation is structurally valid", () => {
    expect(SYSTEM_AUTOMATIONS).toHaveLength(9);
    for (const automation of SYSTEM_AUTOMATIONS) expect(validateGraph(automation.graph), automation.systemKey).toEqual([]);
  });

  test("choice matching, context comparisons and scheduled trigger days", () => {
    expect(matchChoice("2", ["YES", "NO"])).toBe("NO");
    expect(matchChoice(" yes ", ["YES", "NO"])).toBe("YES");
    expect(matchChoice("yes please", ["YES", "NO"])).toBe("YES");
    expect(matchChoice("maybe", ["YES", "NO"])).toBeNull();
    expect(compareContext("5 stars", "gte", 4)).toBe(true);
    expect(compareContext("3", "gte", 4)).toBe(false);
    expect(compareContext("two", "lte", 4)).toBe(false);
    expect(compareContext("Braids please", "contains", "braid")).toBe(true);
    expect(compareContext("", "is_set", undefined)).toBe(false);
    const base = { deletedAt: undefined, customFields: {} } as unknown as Doc<"contacts">;
    const tz = "Africa/Accra";
    expect(scheduledTriggerMatches({ type: "inactivity", days: 60 }, { ...base, lastInteractionAt: Date.parse("2026-09-26T10:00:00Z") }, "2026-11-25", tz)).toBe(true);
    expect(scheduledTriggerMatches({ type: "inactivity", days: 60 }, { ...base, lastInteractionAt: Date.parse("2026-09-25T10:00:00Z") }, "2026-11-25", tz)).toBe(false);
    expect(scheduledTriggerMatches({ type: "inactivity", days: 30, basis: "lastVisitAt" }, { ...base, lastVisitAt: Date.parse("2026-10-26T10:00:00Z") }, "2026-11-25", tz)).toBe(true);
    expect(scheduledTriggerMatches({ type: "date_field", field: "birthday", offsetDays: 0 }, { ...base, birthday: "11-25" }, "2026-11-25", tz)).toBe(true);
    expect(scheduledTriggerMatches({ type: "date_field", field: "birthday", offsetDays: 0 }, { ...base, birthday: "02-29" }, "2027-02-28", tz)).toBe(true);
    expect(scheduledTriggerMatches({ type: "date_field", field: "birthday", offsetDays: 0 }, { ...base, birthday: "02-29" }, "2028-02-28", tz)).toBe(false);
    expect(scheduledTriggerMatches({ type: "date_field", field: "custom.appointment_date", offsetDays: -1 }, { ...base, customFields: { appointment_date: "2026-11-26" } }, "2026-11-25", tz)).toBe(true);
    expect(scheduledTriggerMatches({ type: "date_field", field: "custom.appointment_date", offsetDays: -1 }, { ...base, customFields: { appointment_date: "2026-11-25" } }, "2026-11-25", tz)).toBe(false);
  });
});

describe("runtime", () => {
  test("lead capture from a QR code: question, saved answer, contact update, wait, task, completion", async () => {
    const { t, owner, businessId, whatsappChannelId } = await setup();
    const lead = SYSTEM_AUTOMATIONS.find(item => item.systemKey === "lead_capture")!;
    const automationId = await activeAutomation(t, businessId, owner.id, lead.graph);
    const link = await owner.as.mutation(api.capture.mutations.create, { businessId, channelId: whatsappChannelId, kind: "qr", name: "Counter", openingMessage: "Hi!" });
    await contact(t, businessId); // Ama, an existing customer who scans the code
    await owner.as.mutation(api.channels.mutations.simulateInbound, { businessId, phone: "0241234567", body: "Hi!", channelType: "whatsapp", refToken: link.refToken });
    await settle(t);
    const [run] = await runsOf(t, automationId);
    expect(run).toMatchObject({ status: "waiting_reply", currentNodeId: "ask" });
    expect((await outbound(t)).map(message => message.body)).toEqual(["Thanks for contacting owner's business! Which service are you interested in?"]);

    await owner.as.mutation(api.channels.mutations.simulateInbound, { businessId, phone: "0241234567", body: "Braids", channelType: "whatsapp" });
    await settle(t);
    let current = (await runsOf(t, automationId))[0];
    expect(current).toMatchObject({ status: "waiting_time", currentNodeId: "wait", context: { service: "Braids" } });
    expect((await t.run(ctx => ctx.db.get(run.contactId)))?.preferredService).toBe("Braids");
    // The reply was consumed by the run: no second run started.
    expect(await runsOf(t, automationId)).toHaveLength(1);

    await advance(t, DAY + 1_000);
    current = (await runsOf(t, automationId))[0];
    expect(current).toMatchObject({ status: "completed", endReason: "stop_block" });
    const tasks = await t.run(ctx => ctx.db.query("tasks").collect());
    expect(tasks).toMatchObject([{ title: "Follow up with Ama about Braids", assigneeUserId: owner.id, createdBy: "automation", type: "follow_up" }]);
    const steps = (await stepsOf(t, run._id)).map(step => [step.nodeId, step.outcome]);
    expect(steps).toEqual([["trigger", "done"], ["ask", "waiting_reply"], ["save", "done"], ["assign", "done"], ["wait", "waiting_time"], ["task", "done"], ["end", "completed"]]);
    expect(await t.run(ctx => readEntityStats(ctx, "automation", automationId))).toMatchObject({ entered: 1, completed: 1, "node:ask": 1, "node:task": 1 });
    const conversation = await t.run(ctx => ctx.db.query("conversations").first());
    expect(conversation?.activeAutomationRunId).toBeUndefined();
  });

  test("no reply: the timeout branch runs; a stale wake-up after a reply does nothing", async () => {
    const { t, owner, businessId } = await setup();
    const graph = linearGraph([
      { id: "t", type: "trigger", config: { type: "manual" } },
      { id: "q", type: "ask_question", config: { channel: "sms", body: "Coming?", saveAs: "answer", expects: "text", timeoutMinutes: 60 }, next: { reply: "yes", timeout: "no" } },
      { id: "yes", type: "send_sms", config: { body: "Got it: {{answer}}" }, next: { default: "end" } },
      { id: "no", type: "send_sms", config: { body: "No reply" }, next: { default: "end" } },
      { id: "end", type: "stop" },
    ]);
    const automationId = await activeAutomation(t, businessId, owner.id, graph, { category: "appointment_reminder", reentry: "always" });
    const a = await contact(t, businessId);
    await enrol(t, owner, businessId, automationId, [a]);
    await settle(t);
    await advance(t, 61 * 60_000);
    expect((await outbound(t)).map(message => message.body)).toEqual(["Coming?", "No reply"]);

    const b = await contact(t, businessId, { firstName: "Kofi" }, "0201234567");
    await enrol(t, owner, businessId, automationId, [b]);
    await settle(t);
    await owner.as.mutation(api.channels.mutations.simulateInbound, { businessId, phone: "0201234567", body: "On my way", channelType: "sms" });
    await settle(t);
    await advance(t, 61 * 60_000); // the old timeout wake-up fires now and must be ignored
    const bodies = (await outbound(t)).map(message => message.body);
    expect(bodies.filter(body => body === "Got it: On my way")).toHaveLength(1);
    expect(bodies.filter(body => body === "No reply")).toHaveLength(1);
    expect((await runsOf(t, automationId)).map(run => run.status)).toEqual(["completed", "completed"]);
  });

  test("choice questions branch by number or text; unmatched replies keep waiting; notify_team reaches the team", async () => {
    const { t, owner, businessId } = await setup();
    const reminder = SYSTEM_AUTOMATIONS.find(item => item.systemKey === "appointment_reminder")!;
    const automationId = await activeAutomation(t, businessId, owner.id, reminder.graph, { category: "appointment_reminder", reentry: "always" });
    const a = await contact(t, businessId);
    await enrol(t, owner, businessId, automationId, [a]);
    await settle(t);
    await owner.as.mutation(api.channels.mutations.simulateInbound, { businessId, phone: "0241234567", body: "maybe", channelType: "sms" });
    await settle(t);
    expect((await runsOf(t, automationId))[0]).toMatchObject({ status: "waiting_reply" });
    await owner.as.mutation(api.channels.mutations.simulateInbound, { businessId, phone: "0241234567", body: "2", channelType: "sms" });
    await settle(t);
    expect((await runsOf(t, automationId))[0]).toMatchObject({ status: "completed", context: { confirmation: "2" } });
    expect(await t.run(ctx => ctx.db.query("notifications").collect())).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: "follow_up_due", title: "Ama can't make tomorrow's appointment and wants to reschedule." }),
    ]));
  });

  test("conditions on segment rules, saved answers and reply text", async () => {
    const { t, owner, businessId } = await setup();
    const graph = linearGraph([
      { id: "t", type: "trigger", config: { type: "manual" } },
      { id: "vip", type: "condition", config: { rules: { match: "all", include: [{ field: "lifecycleStage", op: "is", value: "vip" }], exclude: [] } }, next: { yes: "q", no: "end" } },
      { id: "q", type: "ask_question", config: { channel: "sms", body: "Rate us 1-5", saveAs: "rating", expects: "text", timeoutMinutes: 60 }, next: { reply: "high", timeout: "end" } },
      { id: "high", type: "condition", config: { contextKey: "rating", op: "gte", value: 4 }, next: { yes: "words", no: "end" } },
      { id: "words", type: "condition", config: { replyContains: "great" }, next: { yes: "tag", no: "end" } },
      { id: "tag", type: "update_contact", config: { field: "custom.rating", fromContext: "rating" }, next: { default: "end" } },
      { id: "end", type: "stop" },
    ]);
    const automationId = await activeAutomation(t, businessId, owner.id, graph, { category: "post_service", reentry: "always" });
    const regular = await contact(t, businessId);
    const vip = await contact(t, businessId, { lifecycleStage: "vip", firstName: "Esi" }, "0551234567");
    await enrol(t, owner, businessId, automationId, [regular, vip]);
    await settle(t);
    await owner.as.mutation(api.channels.mutations.simulateInbound, { businessId, phone: "0551234567", body: "5 - great service", channelType: "sms" });
    await settle(t);
    const runs = await runsOf(t, automationId);
    const steps = await stepsOf(t, runs.find(run => run.contactId === regular)!._id);
    expect(steps.find(step => step.nodeId === "vip")?.outcome).toBe("no");
    expect((await t.run(ctx => ctx.db.get(vip)))?.customFields).toEqual({ rating: "5 - great service" });
    expect((await stepsOf(t, runs.find(run => run.contactId === vip)!._id)).map(step => step.outcome)).toEqual(["done", "yes", "waiting_reply", "yes", "yes", "done", "completed"]);
  });

  test("blocked sends: opted-out contacts stop the run; a closed WhatsApp window logs and continues", async () => {
    const { t, owner, businessId } = await setup();
    const graph = linearGraph([
      { id: "t", type: "trigger", config: { type: "manual" } },
      { id: "wa", type: "send_whatsapp", config: { body: "Free text" } },
      { id: "sms", type: "send_sms", config: { body: "Hello" } },
      { id: "end", type: "stop" },
    ]);
    const automationId = await activeAutomation(t, businessId, owner.id, graph, { category: "post_service", reentry: "always" });
    const a = await contact(t, businessId);
    await enrol(t, owner, businessId, automationId, [a]);
    await settle(t);
    const [run] = await runsOf(t, automationId);
    expect((await stepsOf(t, run._id)).map(step => [step.nodeId, step.detail ?? step.outcome])).toEqual([["t", "done"], ["wa", "Not sent: window_closed"], ["sms", "Sent"], ["end", "completed"]]);
    const b = await contact(t, businessId, { firstName: "Kofi" }, "0201234567");
    await t.run(ctx => optOutContact(ctx, { contactId: b, channel: "sms", reason: "manual", actor: system }));
    await enrol(t, owner, businessId, automationId, [b]);
    await settle(t);
    const blocked = (await runsOf(t, automationId)).find(item => item.contactId === b)!;
    expect(blocked).toMatchObject({ status: "stopped", endReason: "opted_out" });
  });

  test("tags, tag_added triggers (not from automations), conversions recorded, quiet hours defer", async () => {
    const { t, owner, businessId } = await setup();
    const tag = await t.run(ctx => ctx.db.insert("tags", { businessId, name: "VIP", color: "orange", contactCount: 0, createdAt: 0 }));
    const tagger = await activeAutomation(t, businessId, owner.id, linearGraph([
      { id: "t", type: "trigger", config: { type: "manual" } },
      { id: "tag", type: "tag_contact", config: { add: [tag] } },
      { id: "conv", type: "mark_converted", config: { type: "booking" } },
      { id: "end", type: "stop" },
    ]), { reentry: "always" });
    const listener = await activeAutomation(t, businessId, owner.id, linearGraph([
      { id: "t", type: "trigger", config: { type: "tag_added", tagId: tag } }, { id: "end", type: "stop" },
    ]), { reentry: "always" });
    const a = await contact(t, businessId);
    await enrol(t, owner, businessId, tagger, [a]);
    await settle(t);
    expect((await t.run(ctx => ctx.db.get(a)))?.tagIds).toEqual([tag]);
    const [run] = await runsOf(t, tagger);
    expect((await stepsOf(t, run._id)).find(step => step.nodeId === "conv")?.detail).toBe("Conversion recorded");
    const conversions = await t.run(ctx => ctx.db.query("conversions").withIndex("by_contact", q => q.eq("contactId", a)).collect());
    expect(conversions).toMatchObject([{ type: "booking", markedBy: "automation" }]);
    expect(await runsOf(t, listener)).toHaveLength(0); // added by an automation: no loop
    await owner.as.mutation(api.automations.mutations.stopRun, { businessId, runId: run._id }); // no-op on a finished run

    const marketing = await activeAutomation(t, businessId, owner.id, linearGraph([
      { id: "t", type: "trigger", config: { type: "manual" } }, { id: "promo", type: "send_sms", config: { body: "Sale!" } }, { id: "end", type: "stop" },
    ]), { category: "winback", reentry: "always" });
    vi.setSystemTime(Date.parse("2026-11-25T21:00:00Z"));
    await enrol(t, owner, businessId, marketing, [a]);
    await settle(t);
    expect((await runsOf(t, marketing))[0]).toMatchObject({ status: "waiting_time", currentNodeId: "promo", waitUntil: Date.parse("2026-11-26T08:00:00Z") });
    await advance(t, 12 * 3_600_000);
    expect((await runsOf(t, marketing))[0].status).toBe("completed");
  });

  test("re-entry rules and one open run per contact", async () => {
    const { t, owner, businessId } = await setup();
    const graph = linearGraph([{ id: "t", type: "trigger", config: { type: "manual" } }, { id: "w", type: "wait", config: { amount: 1, unit: "hours" } }, { id: "end", type: "stop" }]);
    const once = await activeAutomation(t, businessId, owner.id, graph, { reentry: "never" });
    const again = await activeAutomation(t, businessId, owner.id, graph, { reentry: "after_completion" });
    const a = await contact(t, businessId);
    expect(await enrol(t, owner, businessId, again, [a])).toEqual({ started: 1, skipped: 0 });
    expect(await enrol(t, owner, businessId, again, [a])).toEqual({ started: 0, skipped: 1 });
    await enrol(t, owner, businessId, once, [a]);
    await settle(t);
    await advance(t, 3_600_000 + 1_000);
    expect(await enrol(t, owner, businessId, again, [a])).toEqual({ started: 1, skipped: 0 });
    expect(await enrol(t, owner, businessId, once, [a])).toEqual({ started: 0, skipped: 1 });
    const noConsent = await contact(t, businessId, { consent: { status: "unknown" } }, "0201234567");
    const winback = await activeAutomation(t, businessId, owner.id, graph, { category: "winback" });
    expect(await enrol(t, owner, businessId, winback, [noConsent])).toEqual({ started: 0, skipped: 1 });
  });

  test("edits never change in-flight runs; archive stops them; opt-out and agent replies stop them", async () => {
    const { t, owner, businessId } = await setup();
    const v1 = linearGraph([
      { id: "t", type: "trigger", config: { type: "manual" } }, { id: "w", type: "wait", config: { amount: 1, unit: "hours" } },
      { id: "s", type: "send_sms", config: { body: "Version one" } }, { id: "end", type: "stop" },
    ]);
    const automationId = await activeAutomation(t, businessId, owner.id, v1, { category: "post_service", reentry: "always" });
    const a = await contact(t, businessId);
    await enrol(t, owner, businessId, automationId, [a]);
    await settle(t);
    const v2 = { ...v1, nodes: v1.nodes.map(node => node.id === "s" ? { ...node, config: { body: "Version two" } } : node) };
    await owner.as.mutation(api.automations.mutations.updateGraph, { businessId, automationId, graph: v2 });
    await owner.as.mutation(api.automations.mutations.activate, { businessId, automationId });
    await advance(t, 3_600_000 + 1_000);
    expect((await outbound(t)).map(message => message.body)).toEqual(["Version one"]);
    const b = await contact(t, businessId, {}, "0201234567");
    await enrol(t, owner, businessId, automationId, [b]);
    await settle(t);
    await advance(t, 3_600_000 + 1_000);
    expect((await outbound(t)).map(message => message.body)).toEqual(["Version one", "Version two"]);

    const c = await contact(t, businessId, {}, "0551234567");
    const d = await contact(t, businessId, {}, "0501234567");
    const e = await contact(t, businessId, {}, "0261234567");
    await enrol(t, owner, businessId, automationId, [c, d, e]);
    await settle(t);
    await owner.as.mutation(api.channels.mutations.simulateInbound, { businessId, phone: "0551234567", body: "STOP", channelType: "sms" });
    const conversationId = await t.run(ctx => getOrCreateConversation(ctx, { businessId, contactId: d, channelType: "sms" }));
    expect(await t.run(ctx => pauseRunsOnAgentReply(ctx, conversationId))).toBe(1);
    const byContact = async (id: Id<"contacts">) => (await runsOf(t, automationId)).find(run => run.contactId === id)!;
    expect(await byContact(c)).toMatchObject({ status: "stopped", endReason: "opted_out" });
    expect(await byContact(d)).toMatchObject({ status: "stopped", endReason: "agent_replied" });
    expect(await owner.as.mutation(api.automations.mutations.archive, { businessId, automationId })).toEqual({ stoppedRuns: 1 });
    expect(await byContact(e)).toMatchObject({ status: "stopped", endReason: "automation_archived" });
  });

  test("long flows continue across invocations", async () => {
    const { t, owner, businessId } = await setup();
    const steps = Array.from({ length: 30 }, (_, index) => ({ id: `u${index}`, type: "update_contact" as const, config: { field: "custom.step", value: index } }));
    const automationId = await activeAutomation(t, businessId, owner.id, linearGraph([{ id: "t", type: "trigger", config: { type: "manual" } }, ...steps, { id: "end", type: "stop" }]), { reentry: "always" });
    const a = await contact(t, businessId);
    await enrol(t, owner, businessId, automationId, [a]);
    await settle(t);
    expect((await runsOf(t, automationId))[0]).toMatchObject({ status: "completed", steps: 32 });
    expect((await t.run(ctx => ctx.db.get(a)))?.customFields).toEqual({ step: 29 });
  });
});

describe("management", () => {
  test("activation validates, needs the automations feature and respects the active limit; permissions apply", async () => {
    const { t, owner, businessId } = await setup();
    const stranger = await createUser(t, "stranger@example.com");
    const agent = await createUser(t, "agent@example.com");
    await addMember(t, businessId, agent, "agent");
    await expectAppError(stranger.as.mutation(api.automations.mutations.createFromTemplate, { businessId, systemKey: "birthday_offer" }), "NOT_FOUND");
    await expectAppError(agent.as.mutation(api.automations.mutations.createFromTemplate, { businessId, systemKey: "birthday_offer" }), "FORBIDDEN");
    const birthday = await owner.as.mutation(api.automations.mutations.createFromTemplate, { businessId, systemKey: "birthday_offer" });
    const blank = await owner.as.mutation(api.automations.mutations.create, { businessId, name: "Blank" });
    const broken = linearGraph([{ id: "t", type: "trigger", config: { type: "manual" } }, { id: "s", type: "send_sms", config: {} }, { id: "end", type: "stop" }]);
    await owner.as.mutation(api.automations.mutations.updateGraph, { businessId, automationId: blank, graph: broken });
    expect((await expectAppError(owner.as.mutation(api.automations.mutations.activate, { businessId, automationId: blank }), "VALIDATION")).message).toBe("Write the SMS.");
    await owner.as.mutation(api.automations.mutations.activate, { businessId, automationId: birthday });
    const fixed = linearGraph([{ id: "t", type: "trigger", config: { type: "manual" } }, { id: "s", type: "send_sms", config: { body: "Hi" } }, { id: "end", type: "stop" }]);
    await owner.as.mutation(api.automations.mutations.updateGraph, { businessId, automationId: blank, graph: fixed });
    const limit = await expectAppError(owner.as.mutation(api.automations.mutations.activate, { businessId, automationId: blank }), "PLAN_LIMIT");
    expect(limit.limit).toBe("activeAutomations");
    await owner.as.mutation(api.automations.mutations.pause, { businessId, automationId: birthday });
    await owner.as.mutation(api.automations.mutations.activate, { businessId, automationId: blank });
    const detail = await agent.as.query(api.automations.queries.get, { businessId, automationId: blank });
    expect(detail).toMatchObject({ automation: { status: "active", publishedVersion: 3 }, hasUnpublishedChanges: false, validation: { errors: [] } });
    const list = await agent.as.query(api.automations.queries.list, { businessId, paginationOpts: { cursor: null, numItems: 10 } });
    expect(list.page.map(row => [row.name, row.status, row.triggerLabel])).toEqual([["Blank", "active", "Enrolled manually"], ["Birthday offer", "paused", "Date reached (birthday, appointment…)"]]);
  });

  test("the daily scan starts runs for contacts crossing an inactivity threshold at 08:00 local time", async () => {
    const { t, owner, businessId } = await setup();
    const winback = SYSTEM_AUTOMATIONS.find(item => item.systemKey === "dormant_winback")!;
    const automationId = await activeAutomation(t, businessId, owner.id, winback.graph, { category: "winback", reentry: "always" });
    const dormant = await contact(t, businessId, { lastInteractionAt: Date.parse("2026-09-27T15:00:00Z") });
    await contact(t, businessId, { lastInteractionAt: Date.parse("2026-10-20T15:00:00Z"), firstName: "Kofi" }, "0201234567");
    // Function time never moves backwards in convex-test, so scan at 08:05 the next day.
    vi.setSystemTime(Date.parse("2026-11-26T08:05:00Z"));
    expect(await t.mutation(internal.automations.internal.dailyScan, {})).toBe(1);
    await settle(t);
    const runs = await runsOf(t, automationId);
    expect(runs.map(run => run.contactId)).toEqual([dormant]);
    expect((await outbound(t)).map(message => message.body)).toEqual(["Hi Ama, we miss you at owner's business! Book this week for 15% off. Reply STOP to opt out."]);
    vi.setSystemTime(Date.parse("2026-11-26T09:05:00Z"));
    expect(await t.mutation(internal.automations.internal.dailyScan, {})).toBe(0);
  });

  test("test runs use the draft with 5-second waits and no stats; simulate follows answers without sending", async () => {
    const { t, owner, businessId } = await setup();
    const id = await owner.as.mutation(api.automations.mutations.createFromTemplate, { businessId, systemKey: "review_request" });
    const runId = await owner.as.mutation(api.automations.mutations.testRun, { businessId, automationId: id, phone: "0209999999" });
    await settle(t);
    expect(await t.run(ctx => ctx.db.get(runId))).toMatchObject({ isTest: true, status: "waiting_time" });
    await advance(t, 5_000);
    expect(await t.run(ctx => ctx.db.get(runId))).toMatchObject({ status: "waiting_reply", currentNodeId: "ask" });
    await owner.as.mutation(api.channels.mutations.simulateInbound, { businessId, phone: "0209999999", body: "2", channelType: "sms" });
    await settle(t);
    expect(await t.run(ctx => ctx.db.get(runId))).toMatchObject({ status: "completed" });
    expect(await t.run(ctx => readEntityStats(ctx, "automation", id))).toEqual({});
    const { path } = await owner.as.query(api.automations.queries.simulate, { businessId, automationId: id, answers: { ask: "5" } });
    expect(path.map(step => [step.nodeId, step.outcome])).toEqual([["trigger", "continue"], ["wait", "wait 1440 min"], ["ask", "reply “5” → reply"], ["check", "yes"], ["thanks", "send"], ["end", "end"]]);
    expect(path[2].message).toBe("Thanks for choosing owner's business, Ama! How would you rate us from 1 to 5?");
  });
});
