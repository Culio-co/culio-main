import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { readEntityStats } from "../core/events";
import { series, type HomeRange } from "../home/stats";
import { statsDimension } from "../lib/statsScope";
import { dayKey, dayRange } from "../lib/time";

type Cell = string | number | null;
export type Row = { key: string; cells: Cell[]; href?: string };
export type Table = { title: string; columns: string[]; rows: Row[] };
type Point = { day: string; value: number | null };
export type Metric = { label: string; value: number | null; format?: "duration" | "money" | "percent"; currency?: string };
export type Report = { metrics: Metric[]; trend: { label: string; points: Point[] }; tables: Table[]; notes: string[] };
type Stats = { count: number; sum: number };
const noStats: Stats = { count: 0, sum: 0 };
const cap = 1800;
const rate = (count: number, total: number) => total ? count / total * 100 : null;
const average = (sum: number, count: number) => count ? sum / count : null;
const several = (label: string, value: number | null, format?: Metric["format"], currency?: string): Metric =>
  ({ label, value, ...(format && { format }), ...(currency && { currency }) });
const all = (rows: Stats[]) => rows.reduce((total, row) => ({ count: total.count + row.count, sum: total.sum + row.sum }), { ...noStats });
const words = (value: string) => value.replaceAll("_", " ").replace(/^./, character => character.toUpperCase());

function metricData(ctx: QueryCtx, range: HomeRange, metrics: string[]) {
  return Promise.all(metrics.map(metric => series(ctx, range, metric)));
}

function trend(label: string, rows: Awaited<ReturnType<typeof series>>, field: "count" | "sum" = "count") {
  return { label, points: rows.map(row => ({ day: row.day, value: row[field] })) };
}

async function groups(ctx: QueryCtx, range: HomeRange, metric: string, family: string) {
  const prefix = statsDimension(family + ":", range);
  const result = new Map<string, Stats>();
  let remaining = cap;
  for (const day of dayRange(range.from, range.to)) {
    // Scan only this metric's scoped dimension prefix. The budget spans the entire date range.
    const page = await ctx.db.query("statsDaily").withIndex("by_metric_day_dimension", q =>
      q.eq("businessId", range.businessId).eq("metric", metric).eq("day", day)
        .gte("dim", prefix).lt("dim", prefix + "\uffff")).take(remaining + 1);
    for (const row of page.slice(0, remaining)) {
      const key = row.dim.slice(prefix.length);
      if (key.includes("|") || (family === "campaign" && key === "all")) continue;
      const current = result.get(key) ?? { ...noStats };
      current.count += row.count;
      current.sum += row.sum;
      result.set(key, current);
    }
    if (page.length > remaining) return { result, partial: true };
    remaining -= page.length;
  }
  return { result, partial: false };
}

function keys(...maps: Map<string, Stats>[]) {
  return [...new Set(maps.flatMap(map => [...map.keys()]))];
}

async function displayNames(ctx: QueryCtx, businessId: Doc<"businesses">["_id"], entity: string, ids: string[]) {
  const names = new Map<string, string>();
  if (entity === "assignee") {
    const members = await ctx.db.query("businessMembers").withIndex("by_business", q => q.eq("businessId", businessId)).collect();
    for (const member of members) names.set(member.userId, member.name || member.email);
  } else if (entity === "campaign" || entity === "automation" || entity === "segment") {
    const table = entity === "campaign" ? "campaigns" : entity === "automation" ? "automations" : "segments";
    await Promise.all(ids.map(async key => {
      const id = ctx.db.normalizeId(table, key);
      const row = id ? await ctx.db.get(id) : null;
      if (row?.businessId === businessId) names.set(key, row.name);
    }));
  }
  return (key: string) => names.get(key) ?? (entity === "source" || entity === "type" ? words(key) : key === "unassigned" ? "Unassigned" : "Unavailable");
}

const limited = "Some breakdowns reached the rollup limit. Choose a shorter date range for more detail.";
const channelNote = "Older activity may be missing from channel breakdowns where a channel was not recorded.";

async function liveInbox(ctx: QueryCtx, range: HomeRange) {
  const { businessId, branchId, channel } = range;
  const statuses = ["open", "waiting_on_customer", "converted", "closed"] as const;
  const results = await Promise.all(statuses.map(status => ctx.db.query("conversations")
    .withIndex("by_business_status_last", q => q.eq("businessId", businessId).eq("status", status)).take(501)));
  const matches = (row: Doc<"conversations">) => (!branchId || row.branchId === branchId) && (!channel || row.lastChannel === channel);
  const current = results.map(rows => rows.slice(0, 500).filter(matches));
  const open = current.slice(0, 3).flat();
  const candidates = open.filter(row => row.needsReply);
  const contacts = await Promise.all(candidates.map(row => ctx.db.get(row.contactId)));
  const hot = candidates.filter((row, i) => contacts[i]?.deletedAt === undefined && contacts[i]?.businessId === businessId &&
    (row.leadTemperature ?? contacts[i]?.leadTemperature) === "hot").length;
  const byAssignee = new Map<string, number>();
  for (const row of open) {
    const key = row.assigneeUserId ?? "unassigned";
    byAssignee.set(key, (byAssignee.get(key) ?? 0) + 1);
  }
  return { open: open.length, closed: current[3].length, hot, byAssignee, partial: results.some(rows => rows.length > 500) };
}

export async function inboxReport(ctx: QueryCtx, range: HomeRange, live: boolean): Promise<Report> {
  const [data, byAssignee, state] = await Promise.all([
    metricData(ctx, range, ["conversations_new", "first_response", "resolution"]),
    groups(ctx, range, "conversions", "assignee"),
    live ? liveInbox(ctx, range) : null,
  ]);
  const [opened, response, closed] = data.map(all);
  const ids = [...new Set([...byAssignee.result.keys(), ...(state?.byAssignee.keys() ?? [])])];
  const label = await displayNames(ctx, range.businessId, "assignee", ids);
  return {
    metrics: [
      several("New conversations", opened.count), several("Average first response", average(response.sum, response.count), "duration"),
      several("Average resolution time", average(closed.sum, closed.count), "duration"),
      several("Open now", state?.open ?? null), several("Closed now", state?.closed ?? null), several("Hot leads waiting", state?.hot ?? null),
    ],
    trend: trend("New conversations by day", data[0]),
    tables: [{ title: "Conversations and conversions by assignee", columns: ["Assignee", "Open now", "Conversions"],
      rows: ids.map(key => ({ key, cells: [label(key), state?.byAssignee.get(key) ?? null, byAssignee.result.get(key)?.count ?? 0] })) }],
    notes: [channelNote, "Open, closed, and waiting counts show current Inbox state.",
      ...(state?.partial ? ["Live counts cover up to the 500 most recently active conversations per status."] : []),
      ...(byAssignee.partial ? [limited] : [])],
  };
}

export async function leadSourcesReport(ctx: QueryCtx, range: HomeRange): Promise<Report> {
  const [[leads], leadGroups, conversions, costs] = await Promise.all([
    metricData(ctx, range, ["leads_new"]),
    groups(ctx, range, "leads_new", "source"),
    groups(ctx, range, "conversions", "source"),
    groups(ctx, range, "lead_cost", "source"),
  ]);
  const ids = keys(leadGroups.result, conversions.result, costs.result);
  const sourceNames: Record<string, string> = { qr: "QR code", whatsapp_link: "WhatsApp link", google_business: "Google Business", import: "Import", api: "API" };
  const rows = ids.map(key => {
    const count = leadGroups.result.get(key)?.count ?? 0;
    const converted = conversions.result.get(key)?.count ?? 0;
    const cost = costs.result.get(key);
    const amount = cost && count ? (cost.sum / count / 100).toFixed(2) : null;
    return { key, count, cells: [sourceNames[key] ?? words(key), count, converted, rate(converted, count), amount] };
  }).sort((a, b) => b.count - a.count);
  return {
    metrics: [several("New leads", all(leads).count), several("Lead sources with activity", ids.length)],
    trend: trend("New leads by day", leads),
    tables: [{ title: "Lead source performance", columns: ["Source", "Leads", "Conversions", "Conversions per lead (%)", "Cost per lead (USD)"], rows }],
    notes: [channelNote, "Cost per lead is shown only when acquisition costs were recorded.", ...([leadGroups, conversions, costs].some(row => row.partial) ? [limited] : [])],
  };
}

export async function automationsReport(ctx: QueryCtx, range: HomeRange): Promise<Report> {
  const names = ["automation_entered", "automation_completed", "replies", "conversions"];
  const [data, dimensions] = await Promise.all([
    metricData(ctx, range, names.slice(0, 2)), Promise.all(names.map(metric => groups(ctx, range, metric, "automation"))),
  ]);
  const maps = dimensions.map(part => part.result);
  const ids = keys(...maps).sort((a, b) => (maps[0].get(b)?.count ?? 0) - (maps[0].get(a)?.count ?? 0));
  const shown = ids.slice(0, 30);
  const title = await displayNames(ctx, range.businessId, "automation", shown);
  const rows = shown.map(key => ({ key, cells: [title(key), ...maps.map(map => map.get(key)?.count ?? 0)] }));
  return {
    metrics: [several("Entered", all(data[0]).count), several("Completed", all(data[1]).count),
      several("Automation replies", [...maps[2].values()].reduce((n, row) => n + row.count, 0)),
      several("Automation conversions", [...maps[3].values()].reduce((n, row) => n + row.count, 0))],
    trend: trend("Automation entries by day", data[0]),
    tables: [{ title: "Automation performance", columns: ["Automation", "Entered", "Completed", "Replies", "Conversions"], rows }],
    notes: [channelNote, "Step reach uses lifetime counters. Drop-offs count recorded stops and failures at the step.", ...(ids.length > shown.length ? ["Showing the 30 automations with the most entries."] : []),
      ...(dimensions.some(row => row.partial) ? [limited] : [])],
  };
}

export async function automationSteps(ctx: QueryCtx, automation: Doc<"automations">) {
  const counters = await readEntityStats(ctx, "automation", automation._id);
  const graph = automation.publishedGraph ?? automation.graph;
  const nodes = new Map(graph.nodes.map(node => [node.id, words(node.type)]));
  const entered = counters.entered ?? 0;
  const ids = new Set(Object.keys(counters).filter(key => /^node(_dropoff)?:/.test(key)).map(key => key.slice(key.indexOf(":") + 1)));
  const rows = [...ids].map(key => {
    const visits = counters["node:" + key] ?? 0;
    return { key, cells: [nodes.get(key) ?? "Former step", key, visits, counters["node_dropoff:" + key] ?? 0, rate(visits, entered)] };
  }).sort((a, b) => Number(b.cells[2]) - Number(a.cells[2]));
  return { title: "Lifetime step reach and drop-offs", columns: ["Step", "Step ID", "Visits", "Recorded drop-offs", "Visits per 100 entries"], rows };
}

export async function segmentsReport(ctx: QueryCtx, range: HomeRange): Promise<Report> {
  const [segments, ...dimensions] = await Promise.all([
    ctx.db.query("segments").withIndex("by_business", q => q.eq("businessId", range.businessId)).order("desc").take(51),
    ...["messages_delivered", "replies", "conversions"].map(metric => groups(ctx, range, metric, "segment")),
  ]);
  const shown = segments.filter(row => row.archivedAt === undefined).slice(0, 50);
  const rows = shown.map(segment => {
    const [delivered, replies, conversions] = dimensions.map(row => row.result.get(segment._id)?.count ?? 0);
    return { key: segment._id, cells: [segment.name, segment.contactCount, delivered, replies, rate(replies, delivered), conversions, rate(conversions, delivered)] };
  });
  return {
    metrics: [several("Segments shown", shown.length)],
    trend: { label: "", points: [] },
    tables: [{ title: "Segment performance", columns: ["Segment", "Current size", "Delivered", "Replies", "Reply rate (%)", "Conversions", "Conversion rate (%)"], rows }],
    notes: ["Current size and recount snapshots describe the whole segment.", channelNote,
      ...(segments.length > 50 ? ["Showing active segments among the 50 most recently created."] : []),
      ...(dimensions.some(row => row.partial) ? [limited] : [])],
  };
}

export async function segmentHistory(ctx: QueryCtx, range: HomeRange, segment: Doc<"segments">, timeZone: string) {
  const data = await series(ctx, { ...range, branchId: undefined, channel: undefined }, "segment_size", "segment:" + segment._id);
  const measured = segment.countUpdatedAt === undefined ? undefined : dayKey(segment.countUpdatedAt, timeZone);
  return { label: segment.name + " size after recounts", points: data.map(row => ({
    day: row.day, value: row.count ? row.sum : row.day === measured ? segment.contactCount : null,
  })) };
}

export async function revenueReport(ctx: QueryCtx, range: HomeRange, currency: string): Promise<Report> {
  const families = ["campaign", "automation", "source", "assignee", "type"];
  const [data, attribution] = await Promise.all([
    Promise.all([series(ctx, range, "conversions"), series(ctx, range, "revenue", "currency:" + currency), series(ctx, range, "reactivated")]),
    Promise.all(families.map(async family => {
      const [conversions, revenue] = await Promise.all([groups(ctx, range, "conversions", family), groups(ctx, range, "revenue", "currency:" + currency + "|" + family)]);
      const ids = keys(conversions.result, revenue.result).sort((a, b) => (conversions.result.get(b)?.count ?? 0) - (conversions.result.get(a)?.count ?? 0));
      const shown = ids.slice(0, 30);
      const label = await displayNames(ctx, range.businessId, family, shown);
      return {
        partial: conversions.partial || revenue.partial || ids.length > 30,
        table: { title: "Attribution by " + family, columns: [words(family), "Conversions", "Recorded value (" + currency + ")"],
          rows: shown.map(key => ({ key, cells: [label(key), conversions.result.get(key)?.count ?? 0, revenue.result.has(key) ? revenue.result.get(key)!.sum / 100 : null] })) },
      };
    })),
  ]);
  return {
    metrics: [several("Conversions", all(data[0]).count), several("Recorded conversion value", all(data[1]).count ? all(data[1]).sum : null, "money", currency),
      several("Reactivated customers", all(data[2]).count)],
    trend: trend("Conversions by day", data[0]), tables: attribution.map(row => row.table),
    notes: [channelNote, "The value summary includes currency-tagged activity in the current workspace currency. The conversion log shows each original amount and currency.",
      ...(attribution.some(row => row.partial) ? [limited, "Each attribution table shows up to 30 groups."] : [])],
  };
}

export async function costsReport(ctx: QueryCtx, range: HomeRange): Promise<Report> {
  const [[cost, credits, delivered, replies], byCampaign, campaignCredits] = await Promise.all([
    Promise.all([
      series(ctx, range, "cost"), series(ctx, range, "sms_credits_used"),
      range.channel === "sms" ? [] : series(ctx, { ...range, channel: "whatsapp" }, "messages_delivered"),
      range.channel === "sms" ? [] : series(ctx, { ...range, channel: "whatsapp" }, "replies"),
    ]),
    groups(ctx, range, "cost", "campaign"), groups(ctx, range, "sms_credits_used", "campaign"),
  ]);
  const amount = all(cost).sum;
  const totalCredits = all(credits).sum;
  const ids = keys(byCampaign.result, campaignCredits.result).sort((a, b) => (byCampaign.result.get(b)?.sum ?? 0) - (byCampaign.result.get(a)?.sum ?? 0));
  const shown = ids.slice(0, 30);
  const label = await displayNames(ctx, range.businessId, "campaign", shown);
  return {
    metrics: [several("Recorded WhatsApp cost", amount, "money", "USD"), several("SMS credits used", totalCredits),
      several("WhatsApp cost per delivery", average(amount, all(delivered).count), "money", "USD"),
      several("WhatsApp cost per reply", average(amount, all(replies).count), "money", "USD")],
    trend: trend("Recorded WhatsApp cost by day (USD cents)", cost, "sum"),
    tables: [
      { title: "SMS credits by day", columns: ["Day", "Credits used"], rows: credits.map(row => ({ key: row.day, cells: [row.day, row.sum] })) },
      { title: "Cost by campaign", columns: ["Campaign", "Recorded WhatsApp cost (USD)", "SMS credits used"],
        rows: shown.map(key => ({ key, cells: [label(key), (byCampaign.result.get(key)?.sum ?? 0) / 100, campaignCredits.result.get(key)?.sum ?? 0] })) },
    ],
    notes: ["WhatsApp costs are recorded estimates. SMS charges use credits rather than a currency conversion. Historical SMS charges are included only when the credit rollup exists.",
      ...(byCampaign.partial || campaignCredits.partial || ids.length > 30 ? [limited, "The campaign table shows up to 30 campaigns."] : [])],
  };
}
