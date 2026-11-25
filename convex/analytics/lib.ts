import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { readEntityStats } from "../core/events";
import { requirePermission } from "../core/tenancy";
import { checkRange, series, type HomeRange } from "../home/stats";
import { CAMPAIGN_ACTIVITY } from "../lib/statsScope";
import { addDays, dayKey, startOfDay } from "../lib/time";
import { requireFeature } from "../plans/lib";
import { channelType } from "../schema/_shared";

export const reportArgs = {
  businessId: v.id("businesses"), fromDay: v.string(), toDay: v.string(),
  channel: v.optional(channelType), branchId: v.optional(v.id("branches")), compare: v.optional(v.boolean()),
};

export type ReportArgs = {
  businessId: HomeRange["businessId"]; fromDay: string; toDay: string;
  branchId?: HomeRange["branchId"]; channel?: HomeRange["channel"]; compare?: boolean;
};

export async function reportScope(ctx: QueryCtx, args: ReportArgs) {
  const { business } = await requirePermission(ctx, args.businessId, "analytics.view");
  if (args.branchId) await requireFeature(ctx, business, "multi_branch");
  const range = { businessId: args.businessId, branchId: args.branchId, channel: args.channel, from: args.fromDay, to: args.toDay };
  const days = await checkRange(ctx, range, business.timezone);
  const prior = args.compare ? { ...range, from: addDays(range.from, -days), to: addDays(range.from, -1) } : null;
  return { business, range, prior };
}

const campaignMetrics = ["messages_sent", "messages_delivered", "replies", "conversions", "opt_outs", "cost"] as const;

const overviewMetrics = [
  "messages_sent", "messages_delivered", "replies", "conversions", "first_response",
  "leads_new", "reactivated", "opt_outs",
] as const;

function sum(rows: Awaited<ReturnType<typeof series>>, key: "count" | "sum" = "count") {
  return rows.reduce((result, row) => result + row[key], 0);
}

export async function overviewData(ctx: QueryCtx, args: HomeRange) {
  const [metrics, bookings, quotes] = await Promise.all([
    Promise.all(overviewMetrics.map(metric => series(ctx, args, metric))),
    series(ctx, args, "conversions", "type:booking"),
    series(ctx, args, "conversions", "type:quote"),
  ]);
  const [sent, delivered, replies, conversions, responses, leads, reactivated, optOuts] = metrics;
  return {
    totals: {
      sent: sum(sent), delivered: sum(delivered), replies: sum(replies), conversions: sum(conversions),
      responseTimeMs: sum(responses, "sum"), responses: sum(responses),
      leads: sum(leads), reactivated: sum(reactivated), bookings: sum(bookings) + sum(quotes), optOuts: sum(optOuts),
    },
    trend: sent.map(({ day, count }, i) => ({
      day, sent: count, delivered: delivered[i].count, replies: replies[i].count, conversions: conversions[i].count,
    })),
  };
}

export async function campaignTrend(ctx: QueryCtx, args: HomeRange) {
  const [sent, delivered, replies, conversions] = await Promise.all(
    campaignMetrics.slice(0, 4).map(metric => series(ctx, args, metric, CAMPAIGN_ACTIVITY)),
  );
  return sent.map(({ day, count }, i) => ({
    day, sent: count, delivered: delivered[i].count, replies: replies[i].count, conversions: conversions[i].count,
  }));
}

export async function readCampaignRow(ctx: QueryCtx, args: HomeRange, business: Doc<"businesses">, campaign: Doc<"campaigns">) {
  const metrics = await Promise.all(campaignMetrics.map(metric => series(ctx, args, metric, `campaign:${campaign._id}`)));
  const [sent, delivered, replies, conversions, optOuts, cost] = metrics.map((rows, i) => sum(rows, i === 5 ? "sum" : "count"));
  const launchedInRange = campaign.launchedAt !== undefined && dayKey(campaign.launchedAt, business.timezone) >= args.from;
  const channels = campaign.channelStrategy.split("_").filter(value => value === "sms" || value === "whatsapp");
  let counts = { sent, delivered, replies, conversions, optOuts };
  // Older workspace demo fixtures only have entity counters and a single activity day.
  if (!Object.values(counts).some(Boolean) && campaign.createdBy === "system" &&
    launchedInRange && !args.branchId && (!args.channel || channels[0] === args.channel)) {
    const stats = await readEntityStats(ctx, "campaign", campaign._id);
    counts = { sent: stats.sent ?? 0, delivered: stats.delivered ?? 0, replies: stats.replies ?? 0,
      conversions: stats.conversions ?? 0, optOuts: stats.opt_outs ?? 0 };
  }
  const hasActivity = Object.values(counts).some(Boolean) || cost > 0;
  if (!hasActivity && (!launchedInRange || args.branchId || (args.channel && !channels.includes(args.channel)))) return null;
  const segment = campaign.audience.segmentId ? await ctx.db.get(campaign.audience.segmentId) : null;
  return {
    id: campaign._id, name: campaign.name, goal: campaign.goal, audience: campaign.audience.contactCount ?? campaign.estimate?.audience ?? null,
    segmentId: segment?.businessId === business._id ? segment._id : null,
    segmentName: segment?.businessId === business._id ? segment.name : null,
    costMinor: sum(metrics[5]) > 0 ? cost : null, ...counts,
  };
}

export function campaignRows(ctx: QueryCtx, range: HomeRange, business: Doc<"businesses">) {
  const end = startOfDay(addDays(range.to, 1), business.timezone);
  return ctx.db.query("campaigns").withIndex("by_business_launched", q =>
    q.eq("businessId", business._id).gt("launchedAt", undefined).lt("launchedAt", end)).order("desc");
}
