import { defineTable } from "convex/server";
import { v } from "convex/values";
import { fieldValue, lit, userId } from "./_shared";

const node = v.object({ id: v.string(), type: v.string(), position: v.object({ x: v.number(), y: v.number() }), config: v.any() });
const edge = v.object({ id: v.string(), source: v.string(), target: v.string(), branch: v.optional(v.string()) });
/** Validator for an automation graph, reused by function arguments. */
export const automationGraph = v.object({ nodes: v.array(node), edges: v.array(edge) });
const graph = automationGraph;

// Spec §4.5. Owned by Agent A.
export const automationsTables = {
  automations: defineTable({
    businessId: v.id("businesses"), name: v.string(), description: v.optional(v.string()), category: v.string(),
    systemKey: v.optional(v.string()), status: lit("draft", "active", "paused", "archived"),
    triggerType: v.string(), triggerConfig: v.any(), // mirrors the trigger node, for index matching
    graph, publishedGraph: v.optional(graph), version: v.number(), publishedVersion: v.optional(v.number()),
    settings: v.object({ reentry: lit("never", "after_completion", "always"), respectQuietHours: v.boolean() }),
    lastRunAt: v.optional(v.number()), createdBy: userId, createdAt: v.number(), updatedAt: v.number(),
  }).index("by_business", ["businessId", "createdAt"]).index("by_business_status", ["businessId", "status"])
    .index("by_trigger", ["businessId", "status", "triggerType"])
    .index("by_status_trigger", ["status", "triggerType"]) // daily scan: active scheduled triggers across businesses
    .searchIndex("search", { searchField: "name", filterFields: ["businessId"] }),
  // Graph snapshot per (automation, version). Runs execute the snapshot of their automationVersion,
  // so edits and re-publishing never change in-flight runs (K11). Additive (CC-A-16).
  automationVersions: defineTable({
    businessId: v.id("businesses"), automationId: v.id("automations"), version: v.number(), graph, createdAt: v.number(),
  }).index("by_automation_version", ["automationId", "version"]),
  automationRuns: defineTable({
    businessId: v.id("businesses"), automationId: v.id("automations"), automationVersion: v.number(),
    contactId: v.id("contacts"), conversationId: v.optional(v.id("conversations")),
    status: lit("running", "waiting_time", "waiting_reply", "completed", "stopped", "failed"),
    currentNodeId: v.string(), wakeToken: v.number(), waitUntil: v.optional(v.number()),
    context: v.record(v.string(), fieldValue), isTest: v.boolean(), steps: v.number(),
    endReason: v.optional(v.string()), startedAt: v.number(), updatedAt: v.number(), endedAt: v.optional(v.number()),
  }).index("by_automation_status", ["automationId", "status"]).index("by_contact_status", ["contactId", "status"])
    .index("by_automation_contact", ["automationId", "contactId"]),
  automationRunSteps: defineTable({
    runId: v.id("automationRuns"), nodeId: v.string(), nodeType: v.string(),
    outcome: v.string(), detail: v.optional(v.string()), at: v.number(),
  }).index("by_run", ["runId", "at"]),
};
