import { v } from "convex/values";
import { query } from "../_generated/server";
import { requireMember } from "../core/tenancy";
import { readUsage } from "../core/usage";
import { isDemoProvider } from "../messaging/providers";

// Spec §7.9: everyone with dashboard access can view channel status. Credentials live in
// channelSecrets and are never returned.

export const list = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    await requireMember(ctx, businessId);
    const rows = await ctx.db.query("channels").withIndex("by_business_type", q => q.eq("businessId", businessId)).take(50);
    return rows.map(row => ({
      _id: row._id, type: row.type, provider: row.provider, demo: isDemoProvider(row.provider), status: row.status, setupStep: row.setupStep,
      displayName: row.displayName, phoneNumber: row.phoneNumber, senderId: row.senderId, capabilities: row.capabilities, isDefault: row.isDefault,
      qualityRating: row.qualityRating, messagingTier: row.messagingTier, lastActivityAt: row.lastActivityAt, lastError: row.lastError,
    }));
  },
});

/** Channels page summary: link counts, SMS credits and whether live WhatsApp signup is configured on this deployment. */
export const overview = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    await requireMember(ctx, businessId);
    const links = await ctx.db.query("captureLinks").withIndex("by_business", q => q.eq("businessId", businessId)).take(500);
    const active = links.filter(link => link.archivedAt === undefined);
    const usage = await readUsage(ctx, businessId);
    const count = (kind: string) => active.filter(link => link.kind === kind).length;
    return {
      links: { qr: count("qr"), whatsapp_link: count("whatsapp_link"), website_widget: count("website_widget"), instagram: count("instagram"), google_business: count("google_business") },
      smsCredits: usage.smsCreditBalance - usage.smsCreditsReserved,
      periodWhatsappMessages: usage.periodWhatsappMessages, periodSmsSegments: usage.periodSmsSegments,
      whatsappSignupAvailable: !!(process.env.META_APP_ID && process.env.META_CONFIG_ID),
    };
  },
});
