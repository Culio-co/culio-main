import { defineTable } from "convex/server";
import { v } from "convex/values";
import { lit, userId } from "./_shared";

// Spec §4.8. Owned by Agent B after G0.
export const platformTables = {
  conversationExports: defineTable({
    businessId: v.id("businesses"), userId, status: lit("pending", "ready", "failed"),
    file: v.optional(v.id("_storage")), count: v.optional(v.number()), expiresAt: v.optional(v.number()),
  }).index("by_user", ["businessId", "userId", "status"]),
  inboxAttachments: defineTable({
    businessId: v.id("businesses"), conversationId: v.id("conversations"), userId,
    storageId: v.id("_storage"), mimeType: v.string(), fileName: v.string(), expiresAt: v.number(),
  }),
  inboxSendRequests: defineTable({
    businessId: v.id("businesses"), userId, conversationId: v.id("conversations"), requestId: v.string(),
    messageId: v.id("messages"), channel: lit("whatsapp", "sms"), deferredUntil: v.optional(v.number()),
  }).index("by_request", ["businessId", "userId", "requestId"]),

  notifications: defineTable({
    businessId: v.id("businesses"), userId, type: v.string(), title: v.string(), body: v.optional(v.string()),
    href: v.string(), severity: lit("info", "warning", "critical"), readAt: v.optional(v.number()), createdAt: v.number(),
  }).index("by_user", ["userId", "businessId", "createdAt"])
    .index("by_user_created", ["userId", "businessId"])
    .index("by_user_unread", ["userId", "businessId", "readAt"]),
  notificationPrefs: defineTable({
    businessId: v.id("businesses"), userId,
    readThrough: v.optional(v.number()),
    emailDigest: v.optional(v.object({ titles: v.array(v.string()), count: v.number() })),
    whatsappLink: v.optional(v.object({
      phone: v.string(), channelId: v.id("channels"), verifiedAt: v.number(), windowEndsAt: v.number(),
    })),
    whatsappChallenge: v.optional(v.object({
      token: v.string(), phone: v.string(), channelId: v.id("channels"), expiresAt: v.number(),
    })),
    prefs: v.record(v.string(), v.object({ inApp: v.boolean(), email: v.boolean(), whatsapp: v.boolean() })),
  }).index("by_user", ["userId", "businessId"])
    .index("by_whatsapp_challenge", ["businessId", "whatsappChallenge.token"])
    .index("by_whatsapp_phone", ["businessId", "whatsappLink.phone"]),

  businessUsage: defineTable({
    businessId: v.id("businesses"), contactCount: v.number(), smsCreditBalance: v.number(), smsCreditsReserved: v.number(),
    period: v.string(), periodSmsSegments: v.number(), periodWhatsappMessages: v.number(), // period = "YYYY-MM"
    warnings: v.record(v.string(), v.number()), // usage key → highest threshold already notified (70|90|100)
    updatedAt: v.number(),
  }).index("by_business", ["businessId"]),
  smsCreditLedger: defineTable({
    businessId: v.id("businesses"), delta: v.number(),
    reason: lit("purchase", "grant", "send", "reserve", "release", "refund", "adjustment"),
    messageId: v.optional(v.id("messages")), campaignId: v.optional(v.id("campaigns")), paymentRef: v.optional(v.string()),
    createdBy: v.optional(userId), createdAt: v.number(),
  }).index("by_business", ["businessId", "createdAt"]).index("by_business_payment", ["businessId", "paymentRef"]),
  aiUsage: defineTable({ businessId: v.id("businesses"), userId, feature: v.string(), requests: v.array(v.number()) })
    .index("by_user_feature", ["businessId", "userId", "feature"])
    .index("by_account_feature", ["userId", "feature"]),
};
