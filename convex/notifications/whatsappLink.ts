import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { findActiveMember } from "../core/tenancy";
import { DAY, MINUTE } from "../lib/time";
import { META_PROVIDER } from "../messaging/providers/metaCloud";

export const CHALLENGE_TIME = 10 * MINUTE;
const command = "CULIO ALERTS";

export async function connectedAlertChannel(ctx: QueryCtx, businessId: Id<"businesses">) {
  const channels = await ctx.db.query("channels").withIndex("by_business_type", q =>
    q.eq("businessId", businessId).eq("type", "whatsapp")).take(50);
  return channels.find(channel => channel.isDefault && usable(channel)) ?? channels.find(usable) ?? null;
}

export function usable(channel: Doc<"channels">) {
  return channel.type === "whatsapp" && channel.provider === META_PROVIDER && channel.status === "connected" && !!channel.phoneNumber;
}

export function verificationUrl(channel: Doc<"channels">, code?: string) {
  return `https://wa.me/${channel.phoneNumber!.replace(/\D/g, "")}?text=${encodeURIComponent(code ? `${command} ${code}` : command)}`;
}

/** Only the connected provider can confirm a sender's number. Internal commands stay out of the CRM. */
export async function consumeAlertCommand(ctx: MutationCtx, channel: Doc<"channels">, phone: string, body: string, at: number) {
  const trimmed = body.trim();
  const token = /^CULIO ALERTS ([a-f0-9-]{36})$/i.exec(trimmed)?.[1]?.toLowerCase();
  const renew = trimmed.toUpperCase() === command;
  if ((!token && !renew) || !usable(channel)) return false;
  const now = Date.now();
  const windowEndsAt = Math.min(at, now) + DAY;
  if (windowEndsAt <= now) return true;
  if (token) {
    const prefs = await ctx.db.query("notificationPrefs").withIndex("by_whatsapp_challenge", q =>
      q.eq("businessId", channel.businessId).eq("whatsappChallenge.token", token)).unique();
    const challenge = prefs?.whatsappChallenge;
    if (prefs && challenge && challenge.expiresAt > now && challenge.phone === phone && challenge.channelId === channel._id &&
      await findActiveMember(ctx, channel.businessId, prefs.userId)) {
      await ctx.db.patch(prefs._id, {
        whatsappLink: { phone, channelId: channel._id, verifiedAt: now, windowEndsAt },
        whatsappChallenge: undefined,
      });
    }
    return true;
  }
  const linked = await ctx.db.query("notificationPrefs").withIndex("by_whatsapp_phone", q =>
    q.eq("businessId", channel.businessId).eq("whatsappLink.phone", phone)).collect();
  for (const prefs of linked) {
    const link = prefs.whatsappLink;
    if (link?.channelId === channel._id && link.windowEndsAt < windowEndsAt && await findActiveMember(ctx, channel.businessId, prefs.userId))
      await ctx.db.patch(prefs._id, { whatsappLink: { ...link, windowEndsAt } });
  }
  return linked.some(prefs => prefs.whatsappLink?.channelId === channel._id);
}
