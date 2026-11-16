import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery, query, type QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";
import { components } from "./_generated/api";
import { freeCheckoutAllowed, freeTestAccessMs } from "./lib/freeCheckout";
import { parseCheckoutReference } from "./lib/checkoutReturn";

export function completedFreeCheckout(ctx: QueryCtx, userId: string) {
    return ctx.db.query("billingFreeTests")
        .withIndex("by_user_state", q => q.eq("userId", userId).eq("state", "completed"))
        .unique();
}

export const canStart = query({
    args: {},
    handler: async ctx => {
        const user = await authComponent.safeGetAuthUser(ctx);
        if (!user?.emailVerified || !freeCheckoutAllowed(user.email)) return false;
        return !(await completedFreeCheckout(ctx, user._id));
    },
});

export const reserve = internalMutation({
    args: { userId: v.string(), email: v.string(), currency: v.union(v.literal("USD"), v.literal("GHS")), successUrl: v.string() },
    handler: async (ctx, { userId, email, currency, successUrl }) => {
        if (!freeCheckoutAllowed(email)) throw new ConvexError("Free checkout is unavailable for this account.");
        if (await completedFreeCheckout(ctx, userId)) throw new ConvexError("This account has already completed its free checkout.");
        const now = Date.now();
        const previous = await ctx.db.query("billingFreeTests")
            .withIndex("by_user", q => q.eq("userId", userId)).order("desc").first();
        if (previous && previous.expiresAt > now && previous.state !== "failed") {
            if (previous.state === "creating" && now - previous._creationTime < 30_000) {
                throw new ConvexError("Checkout is being prepared. Please try again in a moment.");
            }
            return previous;
        }
        const id = await ctx.db.insert("billingFreeTests", {
            userId, email: email.toLowerCase(), currency, state: "creating", expiresAt: now + 1_800_000,
        });
        const destination = new URL(successUrl);
        destination.searchParams.set("attempt", id);
        await ctx.db.patch(id, { successUrl: destination.href });
        return (await ctx.db.get(id))!;
    },
});

export const finish = internalMutation({
    args: {
        id: v.id("billingFreeTests"),
        state: v.union(v.literal("ready"), v.literal("failed"), v.literal("unknown")),
        checkoutId: v.optional(v.string()), checkoutUrl: v.optional(v.string()), expiresAt: v.optional(v.number()),
    },
    handler: async (ctx, { id, ...fields }) => {
        const row = await ctx.db.get(id);
        if (!row || row.state === "completed" || row.state === "ready") return;
        await ctx.db.patch(id, fields);
    },
});

export const getAttempt = internalQuery({
    args: { reference: v.string() },
    handler: async (ctx, { reference }) => {
        if (!parseCheckoutReference(reference)) return null;
        const id = ctx.db.normalizeId("billingFreeTests", reference);
        return id ? ctx.db.get(id) : null;
    },
});

export const complete = internalMutation({
    args: {
        id: v.id("billingFreeTests"), checkoutId: v.string(), userId: v.string(),
        currency: v.union(v.literal("USD"), v.literal("GHS")), completedAt: v.number(),
    },
    handler: async (ctx, args) => {
        const row = await ctx.db.get(args.id);
        if (!row || !freeCheckoutAllowed(row.email)) return;
        if (row.userId !== args.userId || row.currency !== args.currency || row.checkoutId !== args.checkoutId) {
            throw new Error("Free checkout does not match its reservation");
        }
        const user = await ctx.runQuery(components.betterAuth.adapter.findOne, {
            model: "user", where: [{ field: "_id", value: row.userId }],
        });
        if (!user?.emailVerified || typeof user.email !== "string" || user.email.toLowerCase() !== row.email) return;
        if (await completedFreeCheckout(ctx, row.userId)) return;
        await ctx.db.patch(row._id, { state: "completed", accessUntil: args.completedAt + freeTestAccessMs });
    },
});
