import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { requireMember } from "../core/tenancy";
import { fail } from "../lib/errors";
import { isDemoProvider } from "../messaging/providers";
import { CAPTURE_PRESETS, linkStats, linkUrl, prefilledText, redirectTarget } from "./lib";

// Spec §7.9: everyone with dashboard access can view channels and links.

async function present(ctx: QueryCtx, link: Doc<"captureLinks">) {
  const channel = await ctx.db.get(link.channelId);
  return {
    ...link, url: linkUrl(link.code), prefilledText: prefilledText(link),
    redirectTarget: channel ? redirectTarget(link, channel) : null, demo: isDemoProvider(channel?.provider),
    channelName: channel?.displayName ?? null, stats: await linkStats(ctx, link._id),
  };
}

export const list = query({
  args: { businessId: v.id("businesses"), includeArchived: v.optional(v.boolean()), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { businessId, includeArchived, paginationOpts }) => {
    await requireMember(ctx, businessId);
    const base = ctx.db.query("captureLinks").withIndex("by_business", q => q.eq("businessId", businessId)).order("desc");
    const page = await (includeArchived ? base : base.filter(q => q.eq(q.field("archivedAt"), undefined))).paginate(paginationOpts);
    return { ...page, page: await Promise.all(page.page.map(link => present(ctx, link))) };
  },
});

export const get = query({
  args: { businessId: v.id("businesses"), linkId: v.id("captureLinks") },
  handler: async (ctx, { businessId, linkId }) => {
    await requireMember(ctx, businessId);
    const link = await ctx.db.get(linkId);
    if (!link || link.businessId !== businessId) fail("NOT_FOUND", "This link no longer exists.");
    return present(ctx, link);
  },
});

export const presets = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    await requireMember(ctx, businessId);
    return CAPTURE_PRESETS;
  },
});
