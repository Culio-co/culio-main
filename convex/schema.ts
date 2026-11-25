import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { blogFields } from "./lib/blog";
import { analyticsTables } from "./schema/analytics";
import { automationsTables } from "./schema/automations";
import { campaignsTables } from "./schema/campaigns";
import { captureTables } from "./schema/capture";
import { contactsTables } from "./schema/contacts";
import { messagingTables } from "./schema/messaging";
import { platformTables } from "./schema/platform";
import { segmentsTables } from "./schema/segments";
import { templatesTables } from "./schema/templates";
import { tenancyTables } from "./schema/tenancy";

export default defineSchema({
    blogAiUsage: defineTable({ userId: v.string(), requests: v.array(v.number()), coverRequests: v.optional(v.array(v.number())) }).index("by_user", ["userId"]),
    blogPosts: defineTable({
        slug: v.string(), draft: blogFields, publishedSnapshot: v.optional(blogFields),
        published: v.boolean(), firstPublishedAt: v.optional(v.number()), publishedAt: v.optional(v.number()),
        version: v.number(), publishedVersion: v.optional(v.number()),
        createdAt: v.number(), updatedAt: v.number(), createdBy: v.string(), updatedBy: v.string(), legacyKey: v.optional(v.string()),
    }).index("by_slug", ["slug"]).index("by_updated", ["updatedAt"]).index("by_published", ["published", "firstPublishedAt"]).index("by_legacy", ["legacyKey"]),
    blogAssets: defineTable({ storageId: v.id("_storage"), url: v.string(), uploadedBy: v.string(), createdAt: v.number() })
        .index("by_storage", ["storageId"]).index("by_url", ["url"]),
    billing: defineTable({
        userId: v.string(),
        plan: v.union(v.literal("free"), v.literal("culio"), v.literal("enterprise"), v.literal("starter"), v.literal("pro")),
        devAccessOverride: v.optional(v.boolean()),
        status: v.string(),
        customerId: v.optional(v.string()),
        subscriptionId: v.optional(v.string()),
        frequency: v.optional(v.union(v.literal("monthly"), v.literal("annual"))),
        currentPeriodEnd: v.optional(v.number()),
        tierProductId: v.optional(v.string()), tierAmount: v.optional(v.number()),
        prepaidUntil: v.optional(v.number()),
        paidTestUntil: v.optional(v.number()),
        cancelAtPeriodEnd: v.boolean(),
        subscriptionCreatedAt: v.optional(v.number()),
        eventCreatedAt: v.number(),
        updatedAt: v.number(),
    }).index("by_user", ["userId"]).index("by_subscription", ["subscriptionId"]),
    billingCheckouts: defineTable({
        userId: v.string(), frequency: v.union(v.literal("monthly"), v.literal("annual")),
        currency: v.optional(v.union(v.literal("USD"), v.literal("GHS"))),
        amount: v.optional(v.number()),
        paidTest: v.optional(v.boolean()),
        tier: v.optional(v.union(v.literal("starter"), v.literal("pro"))), productId: v.optional(v.string()),
        state: v.union(v.literal("creating"), v.literal("ready"), v.literal("failed"), v.literal("unknown"), v.literal("completed")),
        checkoutId: v.optional(v.string()), checkoutUrl: v.optional(v.string()),
        successUrl: v.optional(v.string()),
        expiresAt: v.number(), createdAt: v.number(),
    }).index("by_user", ["userId"]).index("by_plan", ["userId", "frequency", "currency", "paidTest"])
        .index("by_user_checkout", ["userId", "checkoutId"])
        .index("by_checkout_tier", ["userId", "tier", "frequency"])
        .index("by_user_expiry", ["userId", "expiresAt"]),
    billingFreeTests: defineTable({
        userId: v.string(),
        email: v.string(),
        currency: v.union(v.literal("USD"), v.literal("GHS")),
        state: v.union(v.literal("creating"), v.literal("ready"), v.literal("failed"), v.literal("unknown"), v.literal("completed")),
        successUrl: v.optional(v.string()),
        checkoutId: v.optional(v.string()),
        checkoutUrl: v.optional(v.string()),
        expiresAt: v.number(),
        accessUntil: v.optional(v.number()),
    }).index("by_user", ["userId"])
        .index("by_user_state", ["userId", "state", "email", "accessUntil"])
        .index("by_user_currency", ["userId", "currency"]),
    billingPayments: defineTable({
        userId: v.string(), paymentId: v.string(), checkoutId: v.string(),
        frequency: v.union(v.literal("monthly"), v.literal("annual")),
        amount: v.number(), currency: v.union(v.literal("USD"), v.literal("GHS")), paidAt: v.number(), accessUntil: v.number(),
        paidTest: v.optional(v.boolean()),
    }).index("by_payment", ["paymentId"]).index("by_checkout", ["checkoutId"]).index("by_user", ["userId"]),
    billingEvents: defineTable({
        eventId: v.string(), type: v.string(), createdAt: v.number(), processedAt: v.number(),
    }).index("by_event", ["eventId"]),
    onboarding: defineTable({
        userId: v.string(),
        businessName: v.string(),
        branches: v.number(),
        country: v.string(),
        city: v.string(),
        phone: v.optional(v.string()),
        phoneCountry: v.optional(v.string()),
        industry: v.optional(v.string()),
        subcategory: v.optional(v.string()),
        website: v.optional(v.string()),
        channelChoice: v.optional(v.string()),
        firstTemplateKey: v.optional(v.string()),
        timezone: v.optional(v.string()),
        socials: v.optional(v.record(v.string(), v.string())),
        mainGoal: v.optional(v.union(v.literal("winback"), v.literal("leads"), v.literal("promos"), v.literal("reminders"), v.literal("enquiries"), v.literal("reviews"))),
        currentStep: v.number(),
        completedAt: v.optional(v.number()),
        updatedAt: v.number(),
    }).index("by_user", ["userId"]),
    agentPreviewUsage: defineTable({
        userId: v.string(),
        requests: v.array(v.number()),
    }).index("by_user", ["userId"]),
    signupCounter: defineTable({ count: v.number() }),
    signupAlerts: defineTable({
        userId: v.string(), email: v.string(), number: v.number(),
        status: v.union(v.literal("pending"), v.literal("sent"), v.literal("failed")),
        attempts: v.number(), createdAt: v.number(), deliveredChats: v.optional(v.array(v.string())),
    }).index("by_user", ["userId"]),
    // Dashboard tables (docs/dashboard-technical-spec.md §4). New tables go in the
    // owning domain's convex/schema/<domain>.ts file, not here.
    ...tenancyTables,
    ...contactsTables,
    ...messagingTables,
    ...templatesTables,
    ...segmentsTables,
    ...campaignsTables,
    ...automationsTables,
    ...captureTables,
    ...analyticsTables,
    ...platformTables,
});
