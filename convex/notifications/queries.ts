import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { query, type QueryCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { requireMember } from "../core/tenancy";
import { defaultNotificationChoices, notificationKinds } from "../lib/notificationPreferences";
import { preferences } from "./lib";
import { connectedAlertChannel, verificationUrl, usable } from "./whatsappLink";

function unreadRows(ctx: QueryCtx, businessId: Id<"businesses">, userId: string, readThrough: number) {
  return ctx.db.query("notifications").withIndex("by_user_unread", q =>
    q.eq("userId", userId).eq("businessId", businessId).eq("readAt", undefined).gt("_creationTime", readThrough))
    .order("desc");
}

export const recent = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    const { user } = await requireMember(ctx, businessId);
    const readThrough = (await preferences(ctx, businessId, user._id))?.readThrough ?? 0;
    const [items, unread] = await Promise.all([
      ctx.db.query("notifications").withIndex("by_user_created", q =>
        q.eq("userId", user._id).eq("businessId", businessId)).order("desc").take(25),
      unreadRows(ctx, businessId, user._id, readThrough).take(101),
    ]);
    return { items, unread: Math.min(unread.length, 100), capped: unread.length > 100, readThrough };
  },
});

export const list = query({
  args: { businessId: v.id("businesses"), unreadOnly: v.boolean(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { businessId, unreadOnly, paginationOpts }) => {
    const { user } = await requireMember(ctx, businessId);
    const readThrough = (await preferences(ctx, businessId, user._id))?.readThrough ?? 0;
    const rows = unreadOnly ? unreadRows(ctx, businessId, user._id, readThrough) :
      ctx.db.query("notifications").withIndex("by_user_created", q =>
        q.eq("userId", user._id).eq("businessId", businessId)).order("desc");
    const result = await rows.paginate(paginationOpts);
    return { ...result, page: result.page.map(row => ({
      ...row, unread: row.readAt === undefined && row._creationTime > readThrough,
    })) };
  },
});

export const settings = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    const { user } = await requireMember(ctx, businessId);
    const [prefs, channel] = await Promise.all([
      preferences(ctx, businessId, user._id), connectedAlertChannel(ctx, businessId),
    ]);
    const link = prefs?.whatsappLink;
    const linkedChannel = link && await ctx.db.get(link.channelId);
    return {
      choices: notificationKinds.map(kind => ({ kind, ...defaultNotificationChoices(kind), ...prefs?.prefs[kind] })),
      whatsappAvailable: !!channel,
      whatsapp: link && linkedChannel && usable(linkedChannel) ? {
        phone: link.phone, windowEndsAt: link.windowEndsAt, renewalUrl: verificationUrl(linkedChannel),
      } : null,
    };
  },
});
