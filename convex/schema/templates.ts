import { defineTable } from "convex/server";
import { v } from "convex/values";
import { lit, userId } from "./_shared";

// Spec §4.4. Owned by Agent A.
export const templatesTables = {
  templates: defineTable({
    businessId: v.id("businesses"), name: v.string(), systemKey: v.optional(v.string()),
    category: v.string(), // campaignGoal values + lead_qualification, quote_request, admissions,
                          // payment_reminder, post_service, birthday
    industry: v.optional(v.string()), bestFor: v.optional(v.string()),
    channel: lit("whatsapp", "sms", "both"), language: v.string(),
    body: v.string(), smsBody: v.optional(v.string()), variables: v.array(v.string()),
    buttons: v.array(v.object({ type: lit("quick_reply", "url", "call"), text: v.string(), value: v.optional(v.string()) })),
    footer: v.optional(v.string()), headerMediaStorageId: v.optional(v.id("_storage")),
    waCategory: v.optional(lit("marketing", "utility")),
    status: lit("draft", "submitted", "approved", "rejected", "archived"),
    rejectionReason: v.optional(v.string()), providerTemplateId: v.optional(v.string()),
    providerTemplateName: v.optional(v.string()), submittedAt: v.optional(v.number()),
    lastUsedAt: v.optional(v.number()), createdBy: v.union(userId, v.literal("system")),
    createdAt: v.number(), updatedAt: v.number(),
  }).index("by_business_status", ["businessId", "status"]).index("by_business_channel", ["businessId", "channel"])
    .index("by_provider_template", ["providerTemplateId"]).index("by_business_system_key", ["businessId", "systemKey"])
    .searchIndex("search", { searchField: "name", filterFields: ["businessId"] }),
};
