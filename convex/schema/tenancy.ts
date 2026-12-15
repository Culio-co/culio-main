import { defineTable } from "convex/server";
import { v } from "convex/values";
import { lit, role, userId } from "./_shared";

// Spec §4.1. Owned by Agent B after G0.
export const tenancyTables = {
  businesses: defineTable({
    ownerUserId: userId, name: v.string(), industry: v.optional(v.string()), subcategory: v.optional(v.string()),
    country: v.string(), city: v.string(), timezone: v.string(), currency: v.string(),
    phone: v.optional(v.string()), website: v.optional(v.string()),
    socials: v.optional(v.record(v.string(), v.string())),
    logoStorageId: v.optional(v.id("_storage")), brandColor: v.optional(v.string()),
    mainGoal: v.optional(lit("winback", "leads", "promos", "reminders", "enquiries", "reviews")),
    trialEndsAt: v.number(), sampleDataLoaded: v.boolean(),
    setupDismissedAt: v.optional(v.number()), welcomeSeenAt: v.optional(v.number()),
    deletionRequestedAt: v.optional(v.number()), deletionRequestedBy: v.optional(userId),
    deletionNoticeStatus: v.optional(lit("pending", "sent", "failed")),
    createdAt: v.number(), updatedAt: v.number(),
  }).index("by_owner", ["ownerUserId"]),

  demoSeeds: defineTable({
    businessId: v.id("businesses"),
    contactIds: v.array(v.id("contacts")),
    conversationIds: v.array(v.id("conversations")),
    messageIds: v.array(v.id("messages")),
    taskIds: v.array(v.id("tasks")),
    conversionIds: v.array(v.id("conversions")),
    campaignIds: v.array(v.id("campaigns")),
    templateIds: v.array(v.id("templates")),
    tagIds: v.array(v.id("tags")),
    eventIds: v.array(v.id("events")),
    statIds: v.array(v.id("statsDaily")),
  }).index("by_business", ["businessId"]),

  businessMembers: defineTable({
    businessId: v.id("businesses"), userId, role, name: v.string(), email: v.string(),
    status: lit("active", "removed"), branchIds: v.array(v.id("branches")),
    createdAt: v.number(), removedAt: v.optional(v.number()),
  }).index("by_user", ["userId", "status"]).index("by_business", ["businessId", "status"])
    .index("by_business_user", ["businessId", "userId"]),

  // The uploaded file behind a person's profile photo, so it can be deleted when replaced.
  profilePhotos: defineTable({ userId, storageId: v.id("_storage"), updatedAt: v.number() }).index("by_user", ["userId"]),

  invites: defineTable({
    businessId: v.id("businesses"), email: v.string(), role, tokenHash: v.string(), invitedBy: userId,
    status: lit("pending", "accepted", "revoked", "expired"), expiresAt: v.number(),
    createdAt: v.number(), acceptedAt: v.optional(v.number()), lastSentAt: v.optional(v.number()),
    branchIds: v.optional(v.array(v.id("branches"))),
  }).index("by_token", ["tokenHash"]).index("by_business", ["businessId", "status"]),

  branches: defineTable({
    businessId: v.id("businesses"), name: v.string(), address: v.optional(v.string()), phone: v.optional(v.string()),
    openingHours: v.optional(v.array(v.object({ day: v.number(), open: v.string(), close: v.string(), closed: v.boolean() }))),
    defaultWhatsappChannelId: v.optional(v.id("channels")), defaultSmsChannelId: v.optional(v.id("channels")),
    isDefault: v.boolean(), archivedAt: v.optional(v.number()), createdAt: v.number(),
  }).index("by_business", ["businessId"]),

  userState: defineTable({
    userId, activeBusinessId: v.optional(v.id("businesses")),
    notificationsSeenAt: v.optional(v.number()),
  }).index("by_user", ["userId"]),

  businessSettings: defineTable({
    businessId: v.id("businesses"),
    messaging: v.object({
      sendWindowStart: v.string(), sendWindowEnd: v.string(), // "08:00" – "20:00", business tz
      quietHoursEnabled: v.boolean(), timezoneMode: lit("business", "contact"),
      defaultOptOutText: v.string(), language: v.string(), followUpSlaMinutes: v.number(),
      // Deprecated: chat assignment was removed. Cleared by migrations/removeChatAssignment; delete once it has run.
      autoAssign: v.optional(v.object({ mode: lit("none", "round_robin", "branch"), memberUserIds: v.array(userId), cursor: v.number() })),
      requireCampaignApproval: v.boolean(), pauseAutomationOnAgentReply: v.boolean(),
    }),
    consent: v.object({
      optOutKeywords: v.array(v.string()), // default STOP, UNSUBSCRIBE, NO, CANCEL
      consentSources: v.array(v.string()), marketingRequiresExplicitConsent: v.boolean(),
      doubleOptIn: v.boolean(), importRequiresConsent: v.boolean(),
    }),
    updatedAt: v.number(),
  }).index("by_business", ["businessId"]),

  customFields: defineTable({
    businessId: v.id("businesses"), key: v.string(), label: v.string(),
    type: lit("text", "number", "date", "select", "boolean"), options: v.optional(v.array(v.string())),
    archivedAt: v.optional(v.number()), createdAt: v.number(),
  }).index("by_business", ["businessId"]),

  auditLog: defineTable({
    businessId: v.id("businesses"), actorType: lit("user", "system", "automation", "api"), actorUserId: v.optional(userId),
    action: v.string(), entityType: v.string(), entityId: v.optional(v.string()), summary: v.string(),
    metadata: v.optional(v.any()), at: v.number(),
  }).index("by_business_time", ["businessId", "at"]).index("by_business_entity", ["businessId", "entityType", "at"]),
};
