import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
    signupCounter: defineTable({ count: v.number() }),
    signupAlerts: defineTable({
        userId: v.string(), email: v.string(), number: v.number(),
        status: v.union(v.literal("pending"), v.literal("sent"), v.literal("failed")),
        attempts: v.number(), createdAt: v.number(), deliveredChats: v.optional(v.array(v.string())),
    }).index("by_user", ["userId"]),
    waitlist: defineTable({
        email: v.string(),
        joinedAt: v.number(),
    }).index("by_email", ["email"]),

    leads: defineTable({
        firstName: v.string(),
        lastName: v.string(),
        company: v.string(),
        category: v.string(),
        email: v.string(),
        // E.164 format, e.g. +233241234567
        phone: v.string(),
        consent: v.boolean(),
        consentAt: v.number(),
        source: v.string(),
        createdAt: v.number(),
    })
        .index("by_email", ["email"])
        .index("by_phone", ["phone"]),
});
