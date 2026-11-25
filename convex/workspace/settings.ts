import { v } from "convex/values";
import { internal } from "../_generated/api";
import { action, internalMutation, internalQuery, mutation, query } from "../_generated/server";
import { audit, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { lit } from "../schema/_shared";
import { clock } from "./branchSettings";
import { getSettings } from "./lib";

const scope = { businessId: v.id("businesses") };
const manage = "settings.manage";

export const get = query({
  args: scope,
  handler: async (ctx, { businessId }) => {
    const { business } = await requirePermission(ctx, businessId, manage);
    const [settings, logo] = await Promise.all([
      getSettings(ctx, businessId),
      business.logoStorageId ? ctx.storage.getUrl(business.logoStorageId) : null,
    ]);
    return { business, settings, logo };
  },
});

function webAddress(input: string) {
  const value = input.trim();
  if (!value) return undefined;
  if (value.length <= 2048) {
    try {
      const url = new URL(value);
      if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) return url.toString();
    } catch { /* Report validation below. */ }
  }
  fail("VALIDATION", "Enter website and social links that start with https:// or http://.");
}

export const updateBusiness = mutation({
  args: {
    ...scope, name: v.string(), industry: v.string(), country: v.string(), city: v.string(), timezone: v.string(),
    currency: v.string(), website: v.string(), socials: v.record(v.string(), v.string()), brandColor: v.string(),
  },
  handler: async (ctx, { businessId, ...values }) => {
    const { user } = await requirePermission(ctx, businessId, manage);
    const [name, industry, city] = [values.name, values.industry, values.city].map(value => value.trim());
    const country = values.country.trim().toUpperCase();
    const currency = values.currency.trim().toUpperCase();
    const timezone = values.timezone.trim();
    if (!name || name.length > 120 || !city || city.length > 120 || industry.length > 120)
      fail("VALIDATION", "Enter a business name and city, each up to 120 characters.");
    if (!/^[A-Z]{2}$/.test(country) || !/^[A-Z]{3}$/.test(currency))
      fail("VALIDATION", "Use two letters for the country and three for the currency.");
    const region = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
    const currencyNames = new Intl.DisplayNames(["en"], { type: "currency", fallback: "none" });
    if (!region.of(country) || !currencyNames.of(currency))
      fail("VALIDATION", "Choose a recognized country and currency.");
    try { new Intl.DateTimeFormat("en", { timeZone: timezone }); }
    catch { fail("VALIDATION", "Enter a valid time zone, such as Africa/Accra."); }
    const brandColor = values.brandColor.trim();
    if (brandColor && !/^#[a-f\d]{6}$/i.test(brandColor)) fail("VALIDATION", "Enter a six-digit hex brand color.");
    const links = Object.entries(values.socials);
    if (links.length > 12 || links.some(([name]) => !/^[a-z][a-z0-9_-]{0,24}$/i.test(name)))
      fail("VALIDATION", "Enter up to 12 social links with short labels.");
    const socials = Object.fromEntries(links.flatMap(([key, value]) => {
      const url = webAddress(value);
      return url ? [[key, url]] : [];
    }));
    await ctx.db.patch(businessId, { name, industry: industry || undefined, city, country, timezone, currency,
      website: webAddress(values.website), socials, brandColor: brandColor || undefined, updatedAt: Date.now(),
    });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "settings.business_updated",
      entityType: "business", entityId: businessId, summary: "Business profile updated.",
    });
  },
});

export const checkLogoAccess = internalQuery({
  args: scope,
  handler: async (ctx, { businessId }) => { await requirePermission(ctx, businessId, manage); },
});

export const commitLogo = internalMutation({
  args: { ...scope, storageId: v.optional(v.id("_storage")) },
  handler: async (ctx, { businessId, storageId }) => {
    const { user, business } = await requirePermission(ctx, businessId, manage);
    await ctx.db.patch(businessId, { logoStorageId: storageId, updatedAt: Date.now() });
    if (business.logoStorageId) await ctx.storage.delete(business.logoStorageId);
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "settings.logo_updated",
      entityType: "business", entityId: businessId, summary: storageId ? "Business logo uploaded." : "Business logo removed.",
    });
  },
});

export const setLogo = action({
  args: { ...scope, bytes: v.optional(v.bytes()) },
  handler: async (ctx, { businessId, bytes }): Promise<null> => {
    await ctx.runQuery(internal.workspace.settings.checkLogoAccess, { businessId });
    if (!bytes) {
      await ctx.runMutation(internal.workspace.settings.commitLogo, { businessId });
      return null;
    }
    const data = new Uint8Array(bytes);
    if (!data.length || data.length > 2 * 1024 * 1024) fail("VALIDATION", "Choose a logo up to 2 MB.");
    const header = new TextDecoder().decode(data.slice(0, 12));
    const type = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => data[index] === byte) ? "image/png" :
      data[0] === 255 && data[1] === 216 && data[2] === 255 ? "image/jpeg" :
        header.startsWith("RIFF") && header.endsWith("WEBP") ? "image/webp" : null;
    if (!type) fail("VALIDATION", "Choose a PNG, JPEG, or WebP logo.");
    const storageId = await ctx.storage.store(new Blob([bytes], { type }));
    try { await ctx.runMutation(internal.workspace.settings.commitLogo, { businessId, storageId }); }
    catch (error) { await ctx.storage.delete(storageId); throw error; }
    return null;
  },
});

export const updateMessagingSettings = mutation({
  args: {
    ...scope, sendWindowStart: v.string(), sendWindowEnd: v.string(), quietHoursEnabled: v.boolean(),
    timezoneMode: lit("business", "contact"), defaultOptOutText: v.string(), language: v.string(),
    followUpSlaMinutes: v.number(), requireCampaignApproval: v.boolean(), pauseAutomationOnAgentReply: v.boolean(),
  },
  handler: async (ctx, { businessId, ...fields }) => {
    const { user } = await requirePermission(ctx, businessId, manage);
    const defaultOptOutText = fields.defaultOptOutText.trim();
    const language = fields.language.trim().toLowerCase();
    if (![fields.sendWindowStart, fields.sendWindowEnd].every(value => clock.test(value)) || fields.sendWindowStart === fields.sendWindowEnd ||
      !Number.isInteger(fields.followUpSlaMinutes) || fields.followUpSlaMinutes < 5 || fields.followUpSlaMinutes > 10080 ||
      !defaultOptOutText || defaultOptOutText.length > 160 || !/^[a-z]{2,3}(?:-[a-z]{2})?$/.test(language))
      fail("VALIDATION", "Check the send window, language code, opt-out text and SLA (5–10,080 minutes).");
    const row = await getSettings(ctx, businessId);
    await ctx.db.patch(row._id, { messaging: { ...row.messaging, ...fields, defaultOptOutText, language }, updatedAt: Date.now() });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "settings.messaging_updated",
      entityType: "settings", entityId: row._id, summary: "Messaging preferences updated.",
    });
  },
});

export const updateConsentSettings = mutation({
  args: { ...scope, optOutKeywords: v.array(v.string()), consentSources: v.array(v.string()),
    marketingRequiresExplicitConsent: v.boolean(), doubleOptIn: v.boolean(), importRequiresConsent: v.boolean(),
  },
  handler: async (ctx, { businessId, ...fields }) => {
    const { user } = await requirePermission(ctx, businessId, manage);
    const optOutKeywords = [...new Set(fields.optOutKeywords.map(value => value.trim().toUpperCase()).filter(Boolean))];
    const consentSources = [...new Set(fields.consentSources.map(value => value.trim().toLowerCase()).filter(Boolean))];
    if (!optOutKeywords.includes("STOP") || optOutKeywords.length > 30 || optOutKeywords.some(value => value.length > 40) ||
      consentSources.length > 30 || consentSources.some(value => value.length > 50))
      fail("VALIDATION", "Keep STOP in the keyword list and use at most 30 short keywords or sources.");
    const row = await getSettings(ctx, businessId);
    await ctx.db.patch(row._id, { consent: { ...fields, optOutKeywords, consentSources }, updatedAt: Date.now() });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "settings.consent_updated",
      entityType: "settings", entityId: row._id, summary: "Consent settings updated.",
    });
  },
});
