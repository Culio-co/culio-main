import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { query, type QueryCtx } from "../_generated/server";
import { fail } from "../lib/errors";
import { addDays, startOfDay } from "../lib/time";
import { requireFeature } from "../plans/lib";
import { lit } from "../schema/_shared";
import { periodMetrics } from "./comparison";
import { reportArgs, reportScope, type ReportArgs } from "./lib";
import { analyticsSections, type AnalyticsSection } from "./sections";
import {
  automationSteps, automationsReport, costsReport, inboxReport, leadSourcesReport, revenueReport,
  segmentHistory, segmentsReport,
} from "./reportData";

const sectionValidator = lit("inbox", "lead-sources", "automations", "segments", "revenue", "costs");

async function runReport(ctx: QueryCtx, args: ReportArgs, section: AnalyticsSection) {
  const { business, range, prior } = await reportScope(ctx, args);
  await requireFeature(ctx, business, analyticsSections[section].feature);
  const read = (scope: typeof range, live: boolean) => {
    switch (section) {
      case "inbox": return inboxReport(ctx, scope, live);
      case "lead-sources": return leadSourcesReport(ctx, scope);
      case "automations": return automationsReport(ctx, scope);
      case "segments": return segmentsReport(ctx, scope);
      case "revenue": return revenueReport(ctx, scope, business.currency);
      case "costs": return costsReport(ctx, scope);
    }
  };
  // A second full breakdown would double the query budget. Compare just the previous headline stats and trend.
  const [current, previous] = await Promise.all([
    read(range, true), prior ? periodMetrics(ctx, prior, section, business.currency) : null,
  ]);
  return { current, previous };
}

export const report = query({
  args: { ...reportArgs, section: sectionValidator },
  handler: (ctx, { section, ...args }) => runReport(ctx, args, section),
});

export const stepBreakdown = query({
  args: { ...reportArgs, automationId: v.id("automations") },
  handler: async (ctx, { automationId, ...args }) => {
    const { business } = await reportScope(ctx, args);
    await requireFeature(ctx, business, "standard_analytics");
    const automation = await ctx.db.get(automationId);
    if (!automation || automation.businessId !== business._id) fail("NOT_FOUND", "Automation not found.");
    return automationSteps(ctx, automation);
  },
});

export const segmentSize = query({
  args: { ...reportArgs, segmentId: v.id("segments") },
  handler: async (ctx, { segmentId, ...args }) => {
    const { business, range, prior } = await reportScope(ctx, args);
    await requireFeature(ctx, business, "advanced_analytics");
    const segment = await ctx.db.get(segmentId);
    if (!segment || segment.businessId !== business._id) fail("NOT_FOUND", "Segment not found.");
    const [current, previous] = await Promise.all([
      segmentHistory(ctx, range, segment, business.timezone), prior ? segmentHistory(ctx, prior, segment, business.timezone) : null,
    ]);
    return { current, previous };
  },
});

export const conversions = query({
  args: { ...reportArgs, paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts, ...args }) => {
    const { business, range } = await reportScope(ctx, args);
    await requireFeature(ctx, business, "advanced_analytics");
    const from = startOfDay(range.from, business.timezone);
    const until = startOfDay(addDays(range.to, 1), business.timezone);
    const scope = ctx.db.query("conversions").withIndex("by_business_time", q => q.eq("businessId", business._id).gte("at", from).lt("at", until)).order("desc");
    const rows = await scope.filter(q => q.and(
      range.channel ? q.eq(q.field("channel"), range.channel) : true,
      range.branchId ? q.eq(q.field("branchId"), range.branchId) : true,
    )).paginate({ ...paginationOpts, numItems: Math.min(paginationOpts.numItems, 50), maximumRowsRead: 1000 });
    const page = await Promise.all(rows.page.map(async row => {
      const contact = await ctx.db.get(row.contactId);
      const available = contact?.businessId === business._id && contact.deletedAt === undefined;
      return {
        id: row._id, at: row.at, type: row.type, valueMinor: row.valueMinor ?? null, currency: row.currency ?? business.currency,
        source: row.source ?? null, contactId: available ? contact._id : null,
        contact: available ? [contact.firstName, contact.lastName].filter(Boolean).join(" ") || "Contact" : "Unavailable contact",
      };
    }));
    return { ...rows, page };
  },
});
