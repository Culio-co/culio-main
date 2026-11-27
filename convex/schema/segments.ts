import { defineTable } from "convex/server";
import { v } from "convex/values";
import { lit, userId } from "./_shared";

const rule = v.object({ field: v.string(), op: v.string(), value: v.optional(v.any()) });
/** Validator for `segments.rules`, reused by segment function arguments. */
export const segmentRules = v.object({ match: lit("all", "any"), include: v.array(rule), exclude: v.array(rule) });

// Spec §4.4. Owned by Agent A.
export const segmentsTables = {
  segments: defineTable({
    businessId: v.id("businesses"), name: v.string(), description: v.optional(v.string()),
    type: lit("dynamic", "static"),
    rules: segmentRules,
    contactCount: v.number(), countStatus: lit("fresh", "computing", "stale"), countUpdatedAt: v.optional(v.number()),
    systemKey: v.optional(v.string()), lastUsedAt: v.optional(v.number()),
    createdBy: v.union(userId, v.literal("system")), archivedAt: v.optional(v.number()),
    createdAt: v.number(), updatedAt: v.number(),
  }).index("by_business", ["businessId", "createdAt"])
    .searchIndex("search", { searchField: "name", filterFields: ["businessId"] }),
  segmentMembers: defineTable({ businessId: v.id("businesses"), segmentId: v.id("segments"), contactId: v.id("contacts") })
    .index("by_segment", ["segmentId"]).index("by_segment_contact", ["segmentId", "contactId"]).index("by_contact", ["contactId"]),
};
