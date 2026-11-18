import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { authComponent } from "./auth";
import { countryCodes } from "./lib/countries";
import { businessPhone } from "./lib/regionalPricing";

const minute = 60_000;
const day = 24 * 60 * minute;
const previewRequestsPerMinute = 5;
const previewRequestsPerDay = 20;

export const getMine = query({
    args: {},
    handler: async ctx => {
        const user = await authComponent.getAuthUser(ctx);
        if (!user.emailVerified) throw new ConvexError("Verify your email before continuing.");
        return ctx.db.query("onboarding").withIndex("by_user", q => q.eq("userId", user._id)).unique();
    },
});

export const saveContact = mutation({
    args: { phone: v.string() },
    handler: async (ctx, { phone }) => {
        const user = await authComponent.getAuthUser(ctx);
        if (!user.emailVerified) throw new ConvexError("Verify your email before continuing.");
        const existing = await ctx.db.query("onboarding").withIndex("by_user", q => q.eq("userId", user._id)).unique();
        if (!existing) throw new ConvexError("Save your business country first.");
        const parsed = businessPhone(phone, existing.country);
        if (!parsed) throw new ConvexError("Enter a valid business phone number, including its country code if it is international.");
        await ctx.db.patch(existing._id, { phone: parsed.number, phoneCountry: parsed.country, currentStep: Math.max(existing.currentStep, 3), updatedAt: Date.now() });
    },
});

export const reserveAgentPreview = mutation({
    args: {},
    handler: async ctx => {
        const user = await authComponent.safeGetAuthUser(ctx);
        if (!user) return { status: "unauthenticated" } as const;
        if (!user.emailVerified) return { status: "unverified" } as const;

        const business = await ctx.db.query("onboarding").withIndex("by_user", q => q.eq("userId", user._id)).unique();
        if (!business) return { status: "missing_business" } as const;

        const usage = await ctx.db.query("agentPreviewUsage").withIndex("by_user", q => q.eq("userId", user._id)).unique();
        const now = Date.now();
        const requests = (usage?.requests ?? []).filter(time => time > now - day);
        const minuteReset = requests.at(-previewRequestsPerMinute);
        const dayReset = requests.at(-previewRequestsPerDay);
        const retryAfter = Math.ceil((Math.max((minuteReset ?? 0) + minute, (dayReset ?? 0) + day) - now) / 1000);
        if (retryAfter > 0) return { status: "rate_limited", retryAfter } as const;

        requests.push(now);
        if (usage) await ctx.db.patch(usage._id, { requests });
        else await ctx.db.insert("agentPreviewUsage", { userId: user._id, requests });
        return {
            status: "ok",
            business: { name: business.businessName, city: business.city, country: business.country, branches: business.branches, phone: business.phone },
        } as const;
    },
});

export const saveBusiness = mutation({
    args: { businessName: v.string(), branches: v.number(), country: v.string(), city: v.string() },
    handler: async (ctx, args) => {
        const user = await authComponent.getAuthUser(ctx);
        if (!user.emailVerified) throw new ConvexError("Verify your email before continuing.");
        const businessName = args.businessName.trim();
        const city = args.city.trim();
        if (!businessName || businessName.length > 120) throw new ConvexError("Enter a business name of up to 120 characters.");
        if (!city || city.length > 100) throw new ConvexError("Enter a city of up to 100 characters.");
        if (!Number.isSafeInteger(args.branches) || args.branches < 1) throw new ConvexError("Enter a positive whole number of locations.");
        if (!countryCodes.includes(args.country)) throw new ConvexError("Choose your country.");
        const existing = await ctx.db.query("onboarding").withIndex("by_user", q => q.eq("userId", user._id)).unique();
        const details = { businessName, city, branches: args.branches, country: args.country, updatedAt: Date.now() };
        if (existing) await ctx.db.patch(existing._id, { ...details, currentStep: Math.max(existing.currentStep, 2) });
        else await ctx.db.insert("onboarding", { ...details, userId: user._id, currentStep: 2 });
    },
});
