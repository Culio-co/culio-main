import { defineTable } from "convex/server";
import { v } from "convex/values";
import { channelType, lit, nullableUserId, userId } from "./_shared";

// Spec §4.7. Owned by Agent A.
export const analyticsTables = {
  events: defineTable({
    businessId: v.id("businesses"), branchId: v.optional(v.id("branches")), type: v.string(), at: v.number(), summary: v.string(), // summary is feed-ready text
    showInFeed: v.boolean(), contactId: v.optional(v.id("contacts")), conversationId: v.optional(v.id("conversations")),
    campaignId: v.optional(v.id("campaigns")), automationId: v.optional(v.id("automations")),
    messageId: v.optional(v.id("messages")), captureLinkId: v.optional(v.id("captureLinks")),
    actorUserId: v.optional(userId), channel: v.optional(channelType), source: v.optional(v.string()),
    value: v.optional(v.number()), metadata: v.optional(v.any()),
  }).index("by_business_time", ["businessId", "at"]).index("by_business_feed", ["businessId", "showInFeed", "at"])
    .index("by_branch_feed", ["businessId", "branchId", "showInFeed", "at"])
    .index("by_business_type_time", ["businessId", "type", "at"]).index("by_contact_time", ["contactId", "at"]),

  statsDaily: defineTable({
    businessId: v.id("businesses"), metric: v.string(), dim: v.string(), day: v.string(), shard: v.number(),
    count: v.number(), sum: v.number(), homeGroup: v.optional(v.string()),
  }).index("by_key", ["businessId", "metric", "dim", "day", "shard"])
    .index("by_home_group", ["businessId", "metric", "homeGroup", "day"])
    .index("by_metric_day_dimension", ["businessId", "metric", "day", "dim"]),

  entityStatShards: defineTable({
    businessId: v.id("businesses"), entityType: lit("campaign", "automation", "template", "captureLink", "segment"),
    entityId: v.string(), shard: v.number(), counts: v.record(v.string(), v.number()),
  }).index("by_entity", ["entityType", "entityId", "shard"]),

  conversions: defineTable({
    businessId: v.id("businesses"), contactId: v.id("contacts"), conversationId: v.optional(v.id("conversations")),
    type: lit("booking", "quote", "sale", "visit", "other"), valueMinor: v.optional(v.number()), currency: v.optional(v.string()),
    note: v.optional(v.string()), campaignId: v.optional(v.id("campaigns")), automationId: v.optional(v.id("automations")),
    source: v.optional(v.string()), reactivation: v.boolean(),
    branchId: v.optional(v.id("branches")), channel: v.optional(channelType),
    markedBy: v.union(userId, v.literal("automation")), at: v.number(),
    assigneeUserId: v.optional(nullableUserId), // Deprecated: cleared by migrations/removeChatAssignment; delete once it has run.
  }).index("by_business_time", ["businessId", "at"]).index("by_campaign", ["campaignId", "at"]).index("by_contact", ["contactId", "at"]),
};
