import { defineTable } from "convex/server";
import { v } from "convex/values";
import { channelType, lit, nullableUserId, userId } from "./_shared";

// Spec §4.6. Owned by Agent A.
export const captureTables = {
  captureLinks: defineTable({
    businessId: v.id("businesses"), kind: lit("qr", "whatsapp_link", "website_widget", "instagram", "google_business", "ad"),
    name: v.string(), code: v.string(), refToken: v.string(), // code → URL slug; refToken → short text marker in the opening message
    channelId: v.id("channels"), destination: channelType, openingMessage: v.string(), useCase: v.optional(v.string()),
    tagIds: v.array(v.id("tags")), branchId: v.optional(v.id("branches")),
    assigneeUserId: v.optional(nullableUserId), // Deprecated: cleared by migrations/removeChatAssignment; delete once it has run.
    createdBy: userId, archivedAt: v.optional(v.number()), createdAt: v.number(),
  }).index("by_code", ["code"]).index("by_business", ["businessId", "createdAt"]).index("by_business_ref", ["businessId", "refToken"]),

  integrations: defineTable({
    businessId: v.id("businesses"), key: v.string(), // instagram | google_business | website_form | meta_ads | zapier_webhook
    status: lit("not_connected", "connected", "needs_action"), publicKey: v.optional(v.string()), config: v.any(),
    connectedBy: v.optional(userId), connectedAt: v.optional(v.number()), lastActivityAt: v.optional(v.number()),
  }).index("by_business_key", ["businessId", "key"]).index("by_public_key", ["publicKey"]),
  apiKeys: defineTable({
    businessId: v.id("businesses"), name: v.string(), prefix: v.string(), keyHash: v.string(),
    scopes: v.array(v.string()), createdBy: userId, createdAt: v.number(), lastUsedAt: v.optional(v.number()),
    revokedAt: v.optional(v.number()),
  }).index("by_hash", ["keyHash"]).index("by_business", ["businessId"]),
  webhookEndpoints: defineTable({
    businessId: v.id("businesses"), url: v.string(), secretCiphertext: v.string(), iv: v.string(),
    events: v.array(v.string()), status: lit("active", "paused", "failing"), failureCount: v.number(),
    lastDeliveryAt: v.optional(v.number()), createdBy: userId, createdAt: v.number(),
  }).index("by_business", ["businessId"]),
  webhookDeliveries: defineTable({
    endpointId: v.id("webhookEndpoints"), businessId: v.id("businesses"), event: v.string(),
    payload: v.string(), status: lit("pending", "delivered", "failed"), attempts: v.number(),
    responseStatus: v.optional(v.number()), lastAttemptAt: v.optional(v.number()), createdAt: v.number(),
  }).index("by_endpoint", ["endpointId", "createdAt"]).index("by_status_created", ["status", "createdAt"]),
  // Additive (CC-A-17): fixed-window rate limits and replay markers for the public endpoints (§7.10).
  requestGuards: defineTable({
    key: v.string(), windowStart: v.number(), count: v.number(), expiresAt: v.number(),
  }).index("by_key", ["key", "windowStart"]).index("by_expires", ["expiresAt"]),
};
