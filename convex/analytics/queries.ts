import { paginationOptsValidator, type PaginationOptions } from "convex/server";
import { v } from "convex/values";
import { query, type QueryCtx } from "../_generated/server";
import { requirePermission } from "../core/tenancy";
import { getEntitlements, requireFeature } from "../plans/lib";
import { campaignRows, campaignTrend, overviewData, readCampaignRow, reportArgs, reportScope, type ReportArgs } from "./lib";

export const options = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    const { business } = await requirePermission(ctx, businessId, "analytics.view");
    const { features } = await getEntitlements(ctx, business);
    const branches = features.multi_branch
      ? await ctx.db.query("branches").withIndex("by_business", q => q.eq("businessId", businessId)).collect()
      : [];
    return { branches: branches.filter(row => row.archivedAt === undefined).map(({ _id, name }) => ({ id: _id, name })) };
  },
});

export const overview = query({
  args: reportArgs,
  handler: async (ctx, args) => {
    const { range, prior } = await reportScope(ctx, args);
    const [current, previous] = await Promise.all([overviewData(ctx, range), prior ? overviewData(ctx, prior) : null]);
    return { current, previous };
  },
});

export const campaigns = query({
  args: reportArgs,
  handler: async (ctx, args) => {
    const { range, prior } = await reportScope(ctx, args);
    const [current, previous] = await Promise.all([campaignTrend(ctx, range), prior ? campaignTrend(ctx, prior) : null]);
    return { current, previous };
  },
});

async function reportPage(ctx: QueryCtx, args: ReportArgs, paginationOpts: PaginationOptions, exporting: boolean) {
  const { business, range } = await reportScope(ctx, args);
  if (exporting) await requireFeature(ctx, business, "advanced_analytics");
  const result = await campaignRows(ctx, range, business).paginate({
    ...paginationOpts, numItems: Math.min(paginationOpts.numItems, 8), maximumRowsRead: 12,
  });
  const rows = await Promise.all(result.page.map(campaign => readCampaignRow(ctx, range, business, campaign)));
  return { ...result, page: rows.flatMap(row => row ? [row] : []) };
}

const pageArgs = { ...reportArgs, paginationOpts: paginationOptsValidator };

export const campaignReport = query({
  args: pageArgs,
  handler: (ctx, { paginationOpts, ...args }) => reportPage(ctx, args, paginationOpts, false),
});

export const campaignExport = query({
  args: pageArgs,
  handler: (ctx, { paginationOpts, ...args }) => reportPage(ctx, args, paginationOpts, true),
});
