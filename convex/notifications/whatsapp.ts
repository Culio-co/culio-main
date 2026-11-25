import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, internalQuery } from "../_generated/server";
import { findActiveMember } from "../core/tenancy";
import { decryptSecret, messagingKey } from "../lib/crypto";
import { notificationKinds, notificationLabels } from "../lib/notificationPreferences";
import { lit } from "../schema/_shared";
import { isE164 } from "../lib/phone";
import { META_PROVIDER, metaCloudAdapter } from "../messaging/providers/metaCloud";
import { getEntitlements } from "../plans/lib";
import { preferences } from "./lib";

const recipientArgs = { businessId: v.id("businesses"), userId: v.string(), type: lit(...notificationKinds) };

export const recipient = internalQuery({
  args: recipientArgs,
  handler: async (ctx, { businessId, userId, type }) => {
    const [business, member, prefs] = await Promise.all([
      ctx.db.get(businessId), findActiveMember(ctx, businessId, userId), preferences(ctx, businessId, userId),
    ]);
    const link = prefs?.whatsappLink;
    if (!business || business.deletionRequestedAt !== undefined || !member || !prefs?.prefs[type]?.whatsapp || !link || link.windowEndsAt <= Date.now() || !isE164(link.phone)) return null;
    const channel = await ctx.db.get(link.channelId);
    if (!channel || channel.businessId !== businessId || channel.type !== "whatsapp" || channel.provider !== META_PROVIDER || channel.status !== "connected") return null;
    const blocked = await ctx.db.query("suppressions").withIndex("by_business_phone", q =>
      q.eq("businessId", businessId).eq("phone", link.phone))
      .filter(q => q.or(q.eq(q.field("channel"), "all"), q.eq(q.field("channel"), "whatsapp"))).first();
    if (blocked) return null;
    const { features, status } = await getEntitlements(ctx, business);
    return features.live_channels && status !== "past_due" && status !== "trial_expired"
      ? { channelId: channel._id, phone: link.phone } : null;
  },
});

export const deliver = internalAction({
  args: recipientArgs,
  returns: v.null(),
  handler: async (ctx, args) => {
    const target = await ctx.runQuery(internal.notifications.whatsapp.recipient, args);
    if (!target) return null;
    const { channel, secret } = await ctx.runQuery(internal.messaging.internal.channelForSend, { channelId: target.channelId });
    if (!channel || channel.businessId !== args.businessId || channel.status !== "connected" || channel.provider !== META_PROVIDER || !secret)
      return null;
    const credentials: unknown = JSON.parse(await decryptSecret(secret, messagingKey()));
    const result = await metaCloudAdapter.send({
      channel, secrets: credentials, to: target.phone,
      body: `Culio workspace alert: ${notificationLabels[args.type]}\nOpen Culio for details.`,
    });
    if (!result.ok) throw new Error("WhatsApp notification delivery failed: " + result.reason);
    return null;
  },
});
