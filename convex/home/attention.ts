import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { billingSummaryForUser } from "../billing";
import { campaignStats } from "../campaigns/lib";
import { readStats } from "../core/events";
import { can, type Role } from "../core/permissions";
import { LIVE_SMS_METRIC, readUsage } from "../core/usage";
import { addDays, DAY, dayKey, MINUTE } from "../lib/time";
import type { HomeScope } from "./stats";

const active = ["open", "waiting_on_customer", "converted"] as const;
const limit = 100;
type AttentionRow = {
  kind: string; severity: "critical" | "warning" | "info"; count: number; title: string;
  ownerLabel: string; href: string; cta: string;
};

function inboxHref(args: HomeScope, filter: string) {
  const query = new URLSearchParams({ filter });
  if (args.channel) query.set("channel", args.channel);
  if (args.branchId) query.set("branchId", args.branchId);
  return `/dashboard/inbox?${query}`;
}

async function conversationCount(ctx: QueryCtx, args: HomeScope, rows: Doc<"conversations">[], hot = false) {
  const relevant = rows.filter(row => (!args.channel || row.lastChannel === args.channel));
  const contacts = await Promise.all(relevant.map(row => ctx.db.get(row.contactId)));
  return Math.min(limit, relevant.filter((row, index) => {
    const contact = contacts[index];
    return contact?.businessId === args.businessId && contact.deletedAt === undefined &&
      (!args.branchId || (row.branchId ?? contact.branchId) === args.branchId) &&
      (!hot || (row.leadTemperature ?? contact.leadTemperature) === "hot");
  }).length);
}

async function inboxRows(ctx: QueryCtx, args: HomeScope, now: number): Promise<AttentionRow[]> {
  const { businessId } = args;
  const [unassigned, hotCandidates, overdue, tasks] = await Promise.all([
    ctx.db.query("conversations").withIndex("by_business_assignee_status_unread", q =>
      q.eq("businessId", businessId).eq("assigneeUserId", null).eq("status", "open")).take(limit),
    Promise.all(active.map(status => ctx.db.query("conversations").withIndex("by_business_status_sla", q =>
      q.eq("businessId", businessId).eq("status", status).eq("needsReply", true))
      .filter(q => q.and(q.gte(q.field("lastInboundAt"), 0), q.lte(q.field("lastInboundAt"), now - 30 * MINUTE)))
      .take(limit))),
    Promise.all(active.map(status => ctx.db.query("conversations").withIndex("by_business_status_sla", q =>
      q.eq("businessId", businessId).eq("status", status).eq("needsReply", true).gte("slaDueAt", 0).lt("slaDueAt", now))
      .take(limit))),
    ctx.db.query("tasks").withIndex("by_business_status_due", q =>
      q.eq("businessId", businessId).eq("status", "open").lte("dueAt", now))
      .filter(q => q.eq(q.field("type"), "follow_up")).take(limit),
  ]);
  const [unassignedCount, hotCount, overdueCount, due] = await Promise.all([
    conversationCount(ctx, args, unassigned), conversationCount(ctx, args, hotCandidates.flat(), true),
    conversationCount(ctx, args, overdue.flat()),
    Promise.all(tasks.map(async task => {
      const [thread, contact] = await Promise.all([
        task.conversationId ? ctx.db.get(task.conversationId) : null,
        task.contactId ? ctx.db.get(task.contactId) : null,
      ]);
      return (!task.contactId || (contact?.businessId === businessId && contact.deletedAt === undefined))
        && (!args.branchId || (thread?.branchId ?? contact?.branchId) === args.branchId)
        && (!args.channel || thread?.lastChannel === args.channel);
    })),
  ]);
  const followUp = due.filter(Boolean).length;
  const firstTask = tasks[due.indexOf(true)];
  const followUpHref = followUp === 1 && firstTask && !firstTask.conversationId && firstTask.contactId
    ? `/dashboard/contacts/${firstTask.contactId}` : inboxHref(args, "follow_up_due");
  return [
    { kind: "hot", severity: "critical", count: hotCount, title: "Hot leads waiting", ownerLabel: "Inbox", href: inboxHref(args, "hot_waiting"), cta: "View leads" },
    { kind: "sla", severity: "critical", count: overdueCount, title: "Overdue replies", ownerLabel: "Inbox", href: inboxHref(args, "sla_breached"), cta: "View overdue" },
    { kind: "unassigned", severity: "warning", count: unassignedCount, title: "Unassigned conversations", ownerLabel: "Inbox", href: inboxHref(args, "unassigned_open"), cta: "Assign conversations" },
    { kind: "followups", severity: "warning", count: followUp, title: "Follow-ups due", ownerLabel: "Inbox", href: followUpHref, cta: "Review follow-ups" },
  ];
}

export async function needsAttention(ctx: QueryCtx, args: HomeScope, business: Doc<"businesses">, role: Role, now: number) {
  const { businessId } = args;
  const today = dayKey(now, business.timezone);
  const [inbox, approvals, pending, rejected, channels, recentCampaigns, usage, sms, billing] = await Promise.all([
    can(role, "inbox.manage") ? inboxRows(ctx, args, now) : [],
    can(role, "campaigns.approve") ? ctx.db.query("campaigns").withIndex("by_business_status", q =>
      q.eq("businessId", businessId).eq("status", "pending_approval")).take(limit) : [],
    can(role, "templates.manage") ? ctx.db.query("templates").withIndex("by_business_status", q =>
      q.eq("businessId", businessId).eq("status", "submitted")).take(limit) : [],
    can(role, "templates.manage") ? ctx.db.query("templates").withIndex("by_business_status", q =>
      q.eq("businessId", businessId).eq("status", "rejected")).take(limit) : [],
    can(role, "channels.manage") ? ctx.db.query("channels").withIndex("by_business_type", q => q.eq("businessId", businessId)).collect() : [],
    can(role, "campaigns.manage") ? ctx.db.query("campaigns").withIndex("by_business_launched", q =>
      q.eq("businessId", businessId).gte("launchedAt", now - 7 * DAY)).order("desc").take(limit) : [],
    can(role, "billing.view") ? readUsage(ctx, businessId, { period: false }) : null,
    can(role, "billing.view") ? readStats(ctx, { businessId, metric: LIVE_SMS_METRIC, dim: "all", fromDay: addDays(today, -29), toDay: today }) : [],
    can(role, "billing.view") ? billingSummaryForUser(ctx, business.ownerUserId, "") : null,
  ]);
  const disconnected = channels.filter(channel =>
    (!args.channel || channel.type === args.channel) && (!args.branchId || !channel.branchId || channel.branchId === args.branchId) &&
    ["needs_action", "disconnected", "failed"].includes(channel.status));
  const failed = (await Promise.all(recentCampaigns
    .filter(campaign => !args.channel || campaign.channelStrategy.startsWith(args.channel))
    .map(async campaign => {
      const stats = await campaignStats(ctx, campaign._id);
      const attempted = Math.max(stats.queued, stats.sent + stats.failed);
      return attempted > 0 && stats.failed / attempted > 0.05 ? campaign : null;
    }))).filter(campaign => campaign !== null);
  const balance = usage ? Math.max(0, usage.smsCreditBalance - usage.smsCreditsReserved) : null;
  const smsUsage = sms.reduce((sum, row) => sum + row.sum, 0);
  const severity = { critical: 0, warning: 1, info: 2 };
  const rows: AttentionRow[] = [
    ...inbox,
    { kind: "channel", severity: "critical", count: disconnected.length, title: "Channels need attention", ownerLabel: "Channels", href: disconnected.length === 1 ? `/dashboard/channels/${disconnected[0].type}` : "/dashboard/channels", cta: "Check channels" },
    { kind: "payment", severity: "critical", count: billing && ["past_due", "unpaid"].includes(billing.status) ? 1 : 0, title: "Payment issue", ownerLabel: "Billing", href: "/dashboard/billing", cta: "Review billing" },
    { kind: "credits", severity: "warning", count: balance !== null && args.channel !== "whatsapp" && (balance < 50 || balance < smsUsage * 0.2) ? 1 : 0, title: "SMS credits are low", ownerLabel: "Billing", href: "/dashboard/billing?credits=1", cta: "Manage credits" },
    { kind: "failed", severity: "warning", count: failed.length, title: "Campaigns with failed deliveries", ownerLabel: "Campaigns", href: failed.length === 1 ? `/dashboard/campaigns/${failed[0]._id}` : "/dashboard/campaigns", cta: "Review deliveries" },
    { kind: "approval", severity: "info", count: approvals.length, title: "Campaigns awaiting approval", ownerLabel: "Campaigns", href: "/dashboard/campaigns?tab=draft", cta: "Review approvals" },
    { kind: "templates_pending", severity: "info", count: pending.length, title: "Templates pending approval", ownerLabel: "Templates", href: pending.length === 1 ? `/dashboard/templates/${pending[0]._id}` : "/dashboard/templates", cta: "View templates" },
    { kind: "templates_rejected", severity: "warning", count: rejected.length, title: "Templates rejected", ownerLabel: "Templates", href: rejected.length === 1 ? `/dashboard/templates/${rejected[0]._id}` : "/dashboard/templates", cta: "Review templates" },
  ];
  return rows.filter(row => row.count > 0).sort((a, b) => severity[a.severity] - severity[b.severity]);
}