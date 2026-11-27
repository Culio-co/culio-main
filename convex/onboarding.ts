import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { authComponent } from "./auth";
import { countryCodes } from "./lib/countries";
import { businessPhone } from "./lib/regionalPricing";

import { isValidTimeZone } from "./lib/time";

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

function validLink(value: string) {
    try {
        const url = new URL(value);
        return value.length <= 2048 && ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
    } catch { return false; }
}
export const saveSocials = mutation({
    args: { socials: v.record(v.string(), v.string()) }, returns: v.null(),
    handler: async (ctx, { socials }) => {
        const user = await authComponent.getAuthUser(ctx);
        if (!user.emailVerified) throw new ConvexError("Verify your email before continuing.");
        const profile = await ctx.db.query("onboarding").withIndex("by_user", q => q.eq("userId", user._id)).unique();
        if (!profile) throw new ConvexError("Save your business details first.");
        const entries = Object.entries(socials).filter(([, url]) => url.trim());
        if (entries.some(([key, url]) => !["Instagram","X","Facebook","TikTok","LinkedIn"].includes(key) || !validLink(url))) throw new ConvexError("Enter a valid social profile link.");
        await ctx.db.patch(profile._id, { socials: Object.fromEntries(entries), currentStep: Math.max(profile.currentStep, 4), updatedAt: Date.now() });
        return null;
    },
});
export const saveContact = mutation({
    args: { phone: v.string(), industry: v.optional(v.string()), subcategory: v.optional(v.string()), website: v.optional(v.string()), timezone: v.optional(v.string()) },
    handler: async (ctx, { phone, industry, subcategory, website, timezone }) => {
        const user = await authComponent.getAuthUser(ctx);
        if (!user.emailVerified) throw new ConvexError("Verify your email before continuing.");
        const existing = await ctx.db.query("onboarding").withIndex("by_user", q => q.eq("userId", user._id)).unique();
        if (!existing) throw new ConvexError("Save your business country first.");
        const parsed = businessPhone(phone, existing.country);
        if (!parsed) throw new ConvexError("Enter a valid business phone number, including its country code if it is international.");
        if ((industry?.length ?? 0) > 120 || (subcategory?.length ?? 0) > 120) throw new ConvexError("Choose a shorter category.");
        if (website && !validLink(website)) throw new ConvexError("Enter a valid business website.");
        if (timezone && !isValidTimeZone(timezone)) throw new ConvexError("Choose a valid time zone.");
        await ctx.db.patch(existing._id, { ...(industry !== undefined && { industry }), ...(subcategory !== undefined && { subcategory }),
            ...(website !== undefined && { website: website || undefined }), ...(timezone && { timezone }), phone: parsed.number, phoneCountry: parsed.country, currentStep: Math.max(existing.currentStep, 3), updatedAt: Date.now() });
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
