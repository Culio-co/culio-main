import { defineTable } from "convex/server";
import { v } from "convex/values";
import { channelType, failureReason, leadTemperature, lit, nullableUserId, purpose, userId } from "./_shared";

// Spec §4.3. Owned by Agent A.
export const messagingTables = {
  channels: defineTable({
    businessId: v.id("businesses"), type: channelType, provider: v.string(), // "demo" | "meta_cloud" | "sms:<name>"
    status: lit("not_started", "in_progress", "pending", "connected", "needs_action", "disconnected", "failed"),
    setupStep: v.number(), displayName: v.string(),
    phoneNumber: v.optional(v.string()), senderId: v.optional(v.string()), country: v.optional(v.string()),
    capabilities: v.object({ twoWay: v.boolean(), media: v.boolean(), templates: v.boolean() }),
    wabaId: v.optional(v.string()), phoneNumberId: v.optional(v.string()), metaBusinessId: v.optional(v.string()),
    qualityRating: v.optional(v.string()), messagingTier: v.optional(v.string()),
    lastActivityAt: v.optional(v.number()), lastError: v.optional(v.string()),
    branchId: v.optional(v.id("branches")), isDefault: v.boolean(), createdAt: v.number(), updatedAt: v.number(),
  }).index("by_business_type", ["businessId", "type"]).index("by_phone_number_id", ["phoneNumberId"])
    .index("by_provider_number", ["provider", "phoneNumber"]),
  channelSecrets: defineTable({
    channelId: v.id("channels"), businessId: v.id("businesses"),
    ciphertext: v.string(), iv: v.string(), updatedAt: v.number(),
  }).index("by_channel", ["channelId"]),

  conversations: defineTable({
    businessId: v.id("businesses"), contactId: v.id("contacts"),
    status: lit("open", "waiting_on_customer", "converted", "closed", "spam"),
    branchId: v.optional(v.id("branches")),
    // Deprecated: chat assignment was removed. Cleared by migrations/removeChatAssignment; delete once it has run.
    assigneeUserId: v.optional(nullableUserId),
    lastMessageAt: v.number(), lastMessagePreview: v.string(),
    lastMessageDirection: lit("inbound", "outbound", "internal"), lastChannel: channelType,
    unreadCount: v.number(), needsReply: v.boolean(), slaDueAt: v.optional(v.number()), slaNotifiedAt: v.optional(v.number()),
    firstInboundAt: v.optional(v.number()), lastInboundAt: v.optional(v.number()),
    firstResponseAt: v.optional(v.number()), waWindowExpiresAt: v.optional(v.number()),
    followUpAt: v.optional(v.number()), leadTemperature: v.optional(leadTemperature),
    sourceCampaignId: v.optional(v.id("campaigns")), sourceCaptureLinkId: v.optional(v.id("captureLinks")),
    activeAutomationRunId: v.optional(v.id("automationRuns")),
    convertedAt: v.optional(v.number()), closedAt: v.optional(v.number()), createdAt: v.number(),
  }).index("by_business_contact", ["businessId", "contactId"])
    .index("by_business_last", ["businessId", "lastMessageAt"])
    .index("by_business_status_last", ["businessId", "status", "lastMessageAt"])
    .index("by_business_status_unread", ["businessId", "status", "unreadCount"])
    .index("by_business_needs_reply", ["businessId", "needsReply", "slaDueAt"])
    .index("by_business_status_sla", ["businessId", "status", "needsReply", "slaDueAt"])
    .index("by_business_follow_up", ["businessId", "followUpAt"])
    .index("by_pending_sla", ["status", "needsReply", "slaNotifiedAt", "slaDueAt"]),

  messages: defineTable({
    businessId: v.id("businesses"), conversationId: v.id("conversations"), contactId: v.id("contacts"),
    channelId: v.optional(v.id("channels")), channelType: v.optional(channelType), // undefined for internal notes
    direction: lit("inbound", "outbound", "internal"), kind: lit("text", "template", "media", "note", "system"),
    body: v.string(),
    media: v.optional(v.object({ storageId: v.id("_storage"), mimeType: v.string(), fileName: v.optional(v.string()) })),
    templateId: v.optional(v.id("templates")), templateVars: v.optional(v.record(v.string(), v.string())),
    purpose: v.optional(purpose),
    status: lit("queued", "sending", "sent", "delivered", "read", "failed", "received", "note"),
    failureReason: v.optional(failureReason), failureDetail: v.optional(v.string()), attempts: v.number(),
    providerMessageId: v.optional(v.string()),
    sourceType: lit("agent", "campaign", "automation", "api", "system", "customer"),
    sentByUserId: v.optional(userId), campaignId: v.optional(v.id("campaigns")),
    automationId: v.optional(v.id("automations")), automationRunId: v.optional(v.id("automationRuns")),
    smsSegments: v.optional(v.number()), costMinor: v.optional(v.number()), costCurrency: v.optional(v.string()),
    scheduledFor: v.optional(v.number()), sentAt: v.optional(v.number()), deliveredAt: v.optional(v.number()),
    readAt: v.optional(v.number()), failedAt: v.optional(v.number()), createdAt: v.number(),
  }).index("by_conversation", ["conversationId", "createdAt"])
    .index("by_provider_message", ["providerMessageId"])
    .index("by_campaign", ["campaignId", "status"])
    .index("by_business_status", ["businessId", "status", "createdAt"]),

  savedReplies: defineTable({
    businessId: v.id("businesses"), title: v.string(), body: v.string(),
    shortcut: v.optional(v.string()), createdBy: userId, createdAt: v.number(),
  }).index("by_business", ["businessId"]),
  webhookEvents: defineTable({ provider: v.string(), eventId: v.string(), receivedAt: v.number() })
    .index("by_event", ["provider", "eventId"]) // idempotency, like billingEvents
    .index("by_received", ["receivedAt"]), // additive (A4.4): retention cleanup
};
