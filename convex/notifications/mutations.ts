import { v } from "convex/values";
import { mutation } from "../_generated/server";
import { requireMember } from "../core/tenancy";
import { fail } from "../lib/errors";
import { defaultNotificationChoices, notificationKinds } from "../lib/notificationPreferences";
import { normalizePhone } from "../lib/phone";
import { lit } from "../schema/_shared";
import { preferences } from "./lib";
import { CHALLENGE_TIME, connectedAlertChannel, verificationUrl } from "./whatsappLink";

export const markAllRead = mutation({
  args: { businessId: v.id("businesses") },
  returns: v.null(),
  handler: async (ctx, { businessId }) => {
    const { user } = await requireMember(ctx, businessId);
    const prefs = await preferences(ctx, businessId, user._id);
    const latest = await ctx.db.query("notifications").withIndex("by_user_created", q =>
      q.eq("userId", user._id).eq("businessId", businessId)).order("desc").first();
    if (!latest || latest._creationTime <= (prefs?.readThrough ?? 0)) return null;
    const readThrough = latest._creationTime;
    if (prefs) await ctx.db.patch(prefs._id, { readThrough });
    else await ctx.db.insert("notificationPrefs", { businessId, userId: user._id, prefs: {}, readThrough });
    return null;
  },
});

export const markRead = mutation({
  args: { businessId: v.id("businesses"), notificationId: v.id("notifications") },
  returns: v.null(),
  handler: async (ctx, { businessId, notificationId }) => {
    const { user } = await requireMember(ctx, businessId);
    const row = await ctx.db.get(notificationId);
    if (!row || row.businessId !== businessId || row.userId !== user._id) fail("NOT_FOUND", "Notification not found.");
    if (row.readAt === undefined) await ctx.db.patch(row._id, { readAt: Date.now() });
    return null;
  },
});

export const setPreference = mutation({
  args: { businessId: v.id("businesses"), kind: lit(...notificationKinds), channel: lit("inApp", "email", "whatsapp"), enabled: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { businessId, kind, channel, enabled }) => {
    const { user } = await requireMember(ctx, businessId);
    const existing = await preferences(ctx, businessId, user._id);
    if (channel === "whatsapp" && enabled && !existing?.whatsappLink) fail("VALIDATION", "Verify your WhatsApp number first.");
    const prefs = {
      ...existing?.prefs,
      [kind]: { ...defaultNotificationChoices(kind), ...existing?.prefs[kind], [channel]: enabled },
    };
    if (existing) await ctx.db.patch(existing._id, { prefs });
    else await ctx.db.insert("notificationPrefs", { businessId, userId: user._id, prefs });
    return null;
  },
});

export const startWhatsappVerification = mutation({
  args: { businessId: v.id("businesses"), phone: v.string() },
  handler: async (ctx, { businessId, phone }) => {
    const { user, business } = await requireMember(ctx, businessId);
    const normalized = normalizePhone(phone, business.country);
    if (!normalized) fail("VALIDATION", "Enter a valid WhatsApp phone number.");
    const channel = await connectedAlertChannel(ctx, businessId);
    if (!channel) fail("VALIDATION", "Connect a WhatsApp Business channel first.");

    const token = crypto.randomUUID();
    const expiresAt = Date.now() + CHALLENGE_TIME;
    const whatsappChallenge = { token, phone: normalized.phone, channelId: channel._id, expiresAt };
    const existing = await preferences(ctx, businessId, user._id);
    if (existing) await ctx.db.patch(existing._id, { whatsappChallenge });
    else await ctx.db.insert("notificationPrefs", { businessId, userId: user._id, prefs: {}, whatsappChallenge });
    return { url: verificationUrl(channel, token), expiresAt };
  },
});

export const unlinkWhatsapp = mutation({
  args: { businessId: v.id("businesses") },
  returns: v.null(),
  handler: async (ctx, { businessId }) => {
    const { user } = await requireMember(ctx, businessId);
    const existing = await preferences(ctx, businessId, user._id);
    if (existing) {
      const prefs = Object.fromEntries(Object.entries(existing.prefs).map(([kind, value]) =>
        [kind, { ...value, whatsapp: false }]));
      await ctx.db.patch(existing._id, { prefs, whatsappLink: undefined, whatsappChallenge: undefined });
    }
    return null;
  },
});
