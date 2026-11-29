import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { ALL_DIM, readStats } from "../core/events";
import { fail } from "../lib/errors";
import { CAMPAIGN_ACTIVITY, HOME_METRICS, statsDimension } from "../lib/statsScope";
import { addDays, dayKey, dayRange, diffDays, isDayKey } from "../lib/time";

export type HomeScope = { businessId: Id<"businesses">; branchId?: Id<"branches">; channel?: "whatsapp" | "sms" };
export type HomeRange = HomeScope & { from: string; to: string };
type Metric = typeof HOME_METRICS[number];
const channels = ["whatsapp", "sms"] as const;
const sources = ["manual", "import", "qr", "whatsapp_link", "website", "instagram", "google_business", "ads", "referral", "api", "inbound", "sample"] as const;

export async function checkBranch(ctx: QueryCtx, args: HomeScope) {
  if (!args.branchId) return;
  const branch = await ctx.db.get(args.branchId);
  if (branch?.businessId !== args.businessId || branch.archivedAt !== undefined)
    fail("NOT_FOUND", "This branch is unavailable.");
}

export async function checkRange(ctx: QueryCtx, args: HomeRange, timeZone: string) {
  await checkBranch(ctx, args);
  if (!isDayKey(args.from) || !isDayKey(args.to) || args.to > dayKey(Date.now(), timeZone)) {
    fail("VALIDATION", "Choose valid dates ending today or earlier.");
  }
  const days = diffDays(args.from, args.to) + 1;
  if (days < 1 || days > 90) fail("VALIDATION", "Choose a date range of 1 to 90 days.");
  return days;
}

export function series(ctx: QueryCtx, args: HomeRange, metric: string, dimension = ALL_DIM) {
  const { businessId, branchId, channel, from, to } = args;
  const dim = dimension === ALL_DIM && channel
    ? statsDimension(`channel:${channel}`, { branchId })
    : statsDimension(dimension, { branchId, channel });
  return readStats(ctx, { businessId, metric, dim, fromDay: from, toDay: to });
}

async function total(ctx: QueryCtx, args: HomeRange, metric: string, dimension = ALL_DIM, key: "count" | "sum" = "count") {
  return (await series(ctx, args, metric, dimension)).reduce((sum, row) => sum + row[key], 0);
}

function cardTotal(ctx: QueryCtx, args: HomeRange, metric: Metric) {
  if (metric === "campaigns_sent" && args.channel) {
    const { channel } = args;
    const other = channel === "sms" ? "whatsapp" : "sms";
    const unscoped = { ...args, channel: undefined };
    // Campaign launch events store their strategy. Count mixed campaigns under the primary channel.
    return Promise.all([
      total(ctx, unscoped, metric, `channel:${channel}_only`),
      total(ctx, unscoped, metric, `channel:${channel}_then_${other}`),
    ]).then(([single, mixed]) => single + mixed);
  }
  return total(ctx, args, metric, ALL_DIM, metric === "revenue" ? "sum" : "count");
}

function previousPeriod(args: HomeRange, days: number): HomeRange {
  return { ...args, from: addDays(args.from, -days), to: addDays(args.from, -1) };
}

export function summaryCards(ctx: QueryCtx, args: HomeRange, days: number) {
  const previous = previousPeriod(args, days);
  return Promise.all(HOME_METRICS.map(async metric => {
    const [current, prior, whatsapp, sms] = await Promise.all([
      cardTotal(ctx, args, metric),
      cardTotal(ctx, previous, metric),
      cardTotal(ctx, { ...args, channel: "whatsapp" }, metric),
      cardTotal(ctx, { ...args, channel: "sms" }, metric),
    ]);
    return { metric, current, prior, whatsapp, sms };
  }));
}

export async function grossVolumeStats(ctx: QueryCtx, args: HomeRange, days: number, currency: string) {
  const dimension = `currency:${currency}`;
  const [current, previous] = await Promise.all([
    series(ctx, args, "revenue", dimension),
    series(ctx, previousPeriod(args, days), "revenue", dimension),
  ]);
  return {
    currency,
    points: current.map(({ day, sum }) => ({ day, valueMinor: sum })),
    currentMinor: current.reduce((sum, row) => sum + row.sum, 0),
    previousMinor: previous.reduce((sum, row) => sum + row.sum, 0),
    hasData: current.some(row => row.count > 0),
    hasPreviousData: previous.some(row => row.count > 0),
  };
}

async function bySource(ctx: QueryCtx, args: HomeRange) {
  const rows = await Promise.all(sources.map(async source => ({
    source, count: await total(ctx, args, args.channel ? "enquiries_new" : "leads_new", `source:${source}`),
  })));
  return rows.filter(row => row.count > 0).sort((a, b) => b.count - a.count);
}

type Performance = { key: string; sent: number; replies: number };
async function groups(ctx: QueryCtx, args: HomeRange, family: "segment" | "goal" | "hour") {
  const homeGroup = statsDimension(`${family}:`, args);
  const metrics = ["messages_sent", "replies"] as const;
  const rows = await Promise.all(metrics.map(metric => ctx.db.query("statsDaily")
    .withIndex("by_home_group", q => q.eq("businessId", args.businessId).eq("metric", metric)
      .eq("homeGroup", homeGroup).gte("day", args.from).lte("day", args.to)).collect()));
  const result = new Map<string, Performance>();
  for (const [index, page] of rows.entries()) {
    for (const row of page) {
      const key = row.dim.slice(homeGroup.length);
      const current = result.get(key) ?? { key, sent: 0, replies: 0 };
      if (index === 0) current.sent += row.count;
      else current.replies += row.count;
      result.set(key, current);
    }
  }
  return [...result.values()];
}

const rate = (count: number, sent: number) => sent ? count / sent : 0;
const rank = (rows: Performance[]) => rows.filter(row => row.sent >= 30)
  .sort((a, b) => rate(b.replies, b.sent) - rate(a.replies, a.sent) || b.sent - a.sent);

async function segments(ctx: QueryCtx, args: HomeRange) {
  const results = [];
  for (const row of rank(await groups(ctx, args, "segment"))) {
    const id = ctx.db.normalizeId("segments", row.key);
    const segment = id ? await ctx.db.get(id) : null;
    if (!segment || segment.businessId !== args.businessId || segment.archivedAt !== undefined || !id) continue;
    results.push({ ...row, id, label: segment.name });
    if (results.length === 10) break;
  }
  return results;
}

async function byChannel(ctx: QueryCtx, args: HomeRange) {
  return Promise.all(channels.filter(channel => !args.channel || args.channel === channel).map(async channel => {
    const scope = { ...args, channel };
    const [sent, delivered, replies] = await Promise.all([
      total(ctx, scope, "messages_sent"), total(ctx, scope, "messages_delivered"), total(ctx, scope, "replies"),
    ]);
    return { channel, sent, delivered, replies };
  }));
}

async function campaignFunnelCount(ctx: QueryCtx, args: HomeRange, metric: string) {
  if (args.channel || args.branchId) return total(ctx, args, metric, CAMPAIGN_ACTIVITY);
  // Existing per-campaign rollups cover activity recorded before Home introduced scoped totals.
  const days = await Promise.all(dayRange(args.from, args.to).map(day => ctx.db.query("statsDaily")
    .withIndex("by_metric_day_dimension", q => q.eq("businessId", args.businessId).eq("metric", metric)
      .eq("day", day).gte("dim", "campaign:").lt("dim", "campaign;"))
    .collect()));
  return days.flat().reduce((sum, row) =>
    sum + (row.dim !== CAMPAIGN_ACTIVITY || row.shard === -1 ? row.count : 0), 0);
}

export async function performanceCharts(ctx: QueryCtx, args: HomeRange) {
  const stages = ["messages_sent", "messages_delivered", "replies", "conversions"] as const;
  const [replies, sources, funnel, channels, topSegments] = await Promise.all([
    series(ctx, args, "replies"),
    bySource(ctx, args),
    Promise.all(stages.map(async stage => ({ stage, count: await campaignFunnelCount(ctx, args, stage) }))),
    byChannel(ctx, args),
    segments(ctx, args),
  ]);
  return { replies: replies.map(row => ({ day: row.day, count: row.count })), sources, funnel, channels, topSegments: topSegments.slice(0, 5) };
}

function standout(rows: Performance[]) {
  const [best, ...rest] = rank(rows);
  const sent = rest.reduce((sum, row) => sum + row.sent, 0);
  const replies = rest.reduce((sum, row) => sum + row.replies, 0);
  if (!best || !sent) return;
  const bestRate = rate(best.replies, best.sent);
  const baseline = rate(replies, sent);
  if (bestRate <= baseline) return;
  return { best, bestRate, baseline };
}

const percent = (value: number) => `${Math.round(value * 100)}%`;
const words = (key: string) => key.replaceAll("_", " ");

export async function performanceInsights(ctx: QueryCtx, args: HomeRange) {
  const [segmentsByReply, goals, hours, channels, sources] = await Promise.all([
    segments(ctx, args), groups(ctx, args, "goal"), groups(ctx, args, "hour"), byChannel(ctx, args), bySource(ctx, args),
  ]);
  const insights: { kind: string; text: string; segmentId?: Id<"segments"> }[] = [];
  const segment = standout(segmentsByReply);
  const bestSegment = segmentsByReply.find(row => row.key === segment?.best.key);
  if (segment && bestSegment) insights.push({
    kind: "segment", segmentId: bestSegment.id,
    text: `${bestSegment.label} had a ${percent(segment.bestRate)} reply rate, compared with ${percent(segment.baseline)} across other qualifying segments.`,
  });
  const goal = standout(goals);
  if (goal) insights.push({ kind: "goal", text: `Campaigns for ${words(goal.best.key)} had a ${percent(goal.bestRate)} reply rate, compared with ${percent(goal.baseline)} for other qualifying goals.` });
  const channel = standout(channels.map(row => ({ key: row.channel, sent: row.sent, replies: row.replies })));
  if (channel) insights.push({
    kind: "channel",
    text: `${channel.best.key === "sms" ? "SMS" : "WhatsApp"} had a ${percent(channel.bestRate)} reply rate, compared with ${percent(channel.baseline)} on the other channel.`,
  });
  const hour = standout(hours);
  if (hour) insights.push({
    kind: "hour", text: `Messages sent at ${hour.best.key.padStart(2, "0")}:00 had a ${percent(hour.bestRate)} reply rate, compared with ${percent(hour.baseline)} for other qualifying hours.`,
  });
  const count = sources.reduce((sum, row) => sum + row.count, 0);
  const top = sources[0];
  if (top && top.count >= 30 && count - top.count >= 30) insights.push({
    kind: "source", text: `${words(top.source)} accounted for ${percent(top.count / count)} of leads with a recorded source.`,
  });
  return insights.slice(0, 3);
}
