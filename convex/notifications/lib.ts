import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import { can, type Permission } from "../core/permissions";
import { listActiveMembers } from "../workspace/lib";
import { fail } from "../lib/errors";

import { defaultNotificationChoices, type NotificationKind } from "../lib/notificationPreferences";

export type NotificationType = NotificationKind | "template.rejected";

export function preferences(ctx: QueryCtx, businessId: Id<"businesses">, userId: string) {
  return ctx.db
    .query("notificationPrefs")
    .withIndex("by_user", (q) => q.eq("userId", userId).eq("businessId", businessId))
    .unique();
}
export async function notify(
  ctx: MutationCtx,
  args: {
    businessId: Id<"businesses">;
    to: { userIds?: string[]; permission?: Permission };
    type: NotificationType;
    title: string;
    body?: string;
    href: string;
    severity?: Doc<"notifications">["severity"];
  },
): Promise<void> {
  const { businessId, to, title, body, href, severity = "info" } = args;
  const type = args.type === "template.rejected" ? "template_rejected" : args.type;
  if (!/^\/dashboard(?:[/?#]|$)/.test(href) || href.includes("\\"))
    fail("VALIDATION", "Choose a dashboard notification link.");
  const now = Date.now();
  for (const member of await listActiveMembers(ctx, businessId)) {
    if (!(to.userIds?.includes(member.userId) || (to.permission && can(member.role, to.permission)))) continue;
    const { userId } = member;
    const prefs = await preferences(ctx, businessId, userId);
    const choice = prefs?.prefs[type] ?? defaultNotificationChoices(type);
    if (choice.inApp)
      await ctx.db.insert("notifications", {
        businessId,
        userId,
        type,
        title,
        body,
        href,
        severity,
        createdAt: now,
      });
    if (choice.whatsapp && prefs?.whatsappLink && prefs.whatsappLink.windowEndsAt > now) {
      await ctx.scheduler.runAfter(0, internal.notifications.whatsapp.deliver, {
        businessId, userId, type,
      });
    }
    if (!choice.email) continue;
    const digest = prefs?.emailDigest;
    const titles = digest?.titles ?? [];
    const emailDigest = {
      count: (digest?.count ?? 0) + 1,
      titles: titles.length < 20 ? [...titles, title.slice(0, 160)] : titles,
    };
    const id = prefs?._id ?? (await ctx.db.insert("notificationPrefs", { businessId, userId, prefs: {} }));
    await ctx.db.patch(id, { emailDigest });
    if (!digest) await ctx.scheduler.runAfter(300000, internal.notifications.delivery.flush, { id });
  }
}
