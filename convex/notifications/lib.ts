import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import { can, type Permission } from "../core/permissions";
import { listActiveMembers } from "../workspace/lib";
import { fail } from "../lib/errors";

export type NotificationType =
  | "enquiry.new"
  | "template.rejected"
  | "hot_lead"
  | "conversation_assigned"
  | "sla_breached"
  | "follow_up_due"
  | "campaign_completed"
  | "campaign_failed"
  | "campaign_needs_approval"
  | "template_rejected"
  | "template_approved"
  | "billing_issue"
  | "low_sms_credits"
  | "usage_limit"
  | "automation_failure"
  | "channel_disconnected"
  | "import_completed"
  | "export_ready"
  | "contacts_bulk_completed"
  | "member_joined";
const emailDefaults = new Set<NotificationType>([
  "billing_issue",
  "template_rejected",
  "automation_failure",
  "low_sms_credits",
]);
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
  for (const member of await listActiveMembers(ctx, businessId)) {
    if (!(to.userIds?.includes(member.userId) || (to.permission && can(member.role, to.permission)))) continue;
    const { userId } = member;
    const prefs = await preferences(ctx, businessId, userId);
    const choice = prefs?.prefs[type];
    if (choice?.inApp ?? true)
      await ctx.db.insert("notifications", {
        businessId,
        userId,
        type,
        title,
        body,
        href,
        severity,
        createdAt: Date.now(),
      });
    if (!(choice?.email ?? emailDefaults.has(type))) continue;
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
