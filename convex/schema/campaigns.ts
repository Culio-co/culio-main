import { defineTable } from "convex/server";
import { v } from "convex/values";
import { campaignGoal, channelType, failureReason, lit, userId } from "./_shared";

// Spec §4.4. Owned by Agent A.
export const campaignsTables = {
  campaigns: defineTable({
    businessId: v.id("businesses"), name: v.string(), description: v.optional(v.string()), goal: campaignGoal,
    status: lit("draft", "pending_approval", "scheduled", "running", "completed", "failed", "cancelled"),
    builderStep: v.number(),
    audience: v.object({
      type: lit("segment", "contacts", "upload"), segmentId: v.optional(v.id("segments")),
      importId: v.optional(v.id("imports")), contactCount: v.optional(v.number()),
    }), // "contacts" lists live in campaignRecipients
    channelStrategy: lit("whatsapp_only", "sms_only", "whatsapp_then_sms", "sms_then_whatsapp"),
    whatsappChannelId: v.optional(v.id("channels")), smsChannelId: v.optional(v.id("channels")),
    fallbackAfterMinutes: v.number(),
    message: v.object({
      templateId: v.optional(v.id("templates")), body: v.string(), smsBody: v.optional(v.string()),
      variableDefaults: v.record(v.string(), v.string()),
      cta: v.optional(v.object({ label: v.string(), url: v.string() })),
      mediaStorageId: v.optional(v.id("_storage")),
    }),
    scheduledAt: v.optional(v.number()),
    test: v.optional(v.object({ sentAt: v.number(), toPhone: v.string(), messageId: v.id("messages") })),
    confirmations: v.object({ consent: v.boolean(), smsOptOut: v.boolean() }),
    estimate: v.optional(v.object({
      audience: v.number(), whatsappReachable: v.number(), smsReachable: v.number(),
      excluded: v.object({ noConsent: v.number(), optedOut: v.number(), invalid: v.number(), noChannel: v.number() }),
      whatsappCostMinor: v.number(), smsCredits: v.number(), currency: v.string(), computedAt: v.number(),
    })),
    creditsReserved: v.number(), failureDetail: v.optional(v.string()),
    createdBy: userId, approvedBy: v.optional(userId), launchedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()), createdAt: v.number(), updatedAt: v.number(),
  }).index("by_business_created", ["businessId", "createdAt"]).index("by_business_status", ["businessId", "status", "createdAt"])
    .index("by_business_launched", ["businessId", "launchedAt"])
    .index("by_status_scheduled", ["status", "scheduledAt"])
    .searchIndex("search", { searchField: "name", filterFields: ["businessId"] }),
  campaignRecipients: defineTable({
    businessId: v.id("businesses"), campaignId: v.id("campaigns"), contactId: v.id("contacts"), phone: v.string(),
    channel: v.optional(channelType),
    status: lit("pending", "queued", "sent", "delivered", "read", "failed", "skipped"),
    skipReason: v.optional(failureReason), messageId: v.optional(v.id("messages")),
    fallbackMessageId: v.optional(v.id("messages")), fallbackDueAt: v.optional(v.number()),
    repliedAt: v.optional(v.number()), convertedAt: v.optional(v.number()), optedOutAt: v.optional(v.number()),
    updatedAt: v.number(),
  }).index("by_campaign_status", ["campaignId", "status"]).index("by_campaign_contact", ["campaignId", "contactId"])
    .index("by_contact", ["contactId", "updatedAt"]).index("by_message", ["messageId"])
    .index("by_fallback_message", ["fallbackMessageId"]).index("by_campaign_fallback", ["campaignId", "fallbackDueAt"]),
};
