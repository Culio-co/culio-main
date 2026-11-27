import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { lit } from "../schema/_shared";
import { campaignStats, computeEstimate } from "./lib";

// Spec §7.5 `[contacts.view]`.

const status = lit("draft", "pending_approval", "scheduled", "running", "completed", "failed", "cancelled");
const recipientStatus = lit("pending", "queued", "sent", "delivered", "read", "failed", "skipped");

async function requireCampaign(ctx: QueryCtx, businessId: Id<"businesses">, campaignId: Id<"campaigns">) {
  const campaign = await ctx.db.get(campaignId);
  if (!campaign || campaign.businessId !== businessId) fail("NOT_FOUND", "This campaign no longer exists.");
  return campaign;
}

/** Newest first, optionally by status, with funnel counts per row. */
export const list = query({
  args: { businessId: v.id("businesses"), status: v.optional(status), paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.businessId, "contacts.view");
    const page = await (args.status
      ? ctx.db.query("campaigns").withIndex("by_business_status", q => q.eq("businessId", args.businessId).eq("status", args.status!))
      : ctx.db.query("campaigns").withIndex("by_business_created", q => q.eq("businessId", args.businessId))
    ).order("desc").paginate(args.paginationOpts);
    return { ...page, page: await Promise.all(page.page.map(async campaign => ({ ...campaign, stats: await campaignStats(ctx, campaign._id) }))) };
  },
});

/** Campaign, funnel stats and names of its segment and template. */
export const get = query({
  args: { businessId: v.id("businesses"), campaignId: v.id("campaigns") },
  handler: async (ctx, { businessId, campaignId }) => {
    await requirePermission(ctx, businessId, "contacts.view");
    const campaign = await requireCampaign(ctx, businessId, campaignId);
    const segment = campaign.audience.segmentId ? await ctx.db.get(campaign.audience.segmentId) : null;
    const template = campaign.message.templateId ? await ctx.db.get(campaign.message.templateId) : null;
    return {
      campaign, stats: await campaignStats(ctx, campaignId),
      segment: segment ? { _id: segment._id, name: segment.name, contactCount: segment.contactCount } : null,
      template: template ? {
        _id: template._id, name: template.name, status: template.status, channel: template.channel,
        body: template.body, smsBody: template.smsBody, footer: template.footer, buttons: template.buttons,
      } : null,
    };
  },
});

/** Live estimate for the builder (audience, reachability per channel, exclusions, cost). Exact up to 1,000 contacts. */
export const estimate = query({
  args: { businessId: v.id("businesses"), campaignId: v.id("campaigns") },
  handler: async (ctx, { businessId, campaignId }) => {
    await requirePermission(ctx, businessId, "contacts.view");
    return computeEstimate(ctx, await requireCampaign(ctx, businessId, campaignId));
  },
});

/** Recipients, optionally by status, with the contact's name. */
export const recipients = query({
  args: { businessId: v.id("businesses"), campaignId: v.id("campaigns"), status: v.optional(recipientStatus), paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.businessId, "contacts.view");
    await requireCampaign(ctx, args.businessId, args.campaignId);
    const page = await (args.status
      ? ctx.db.query("campaignRecipients").withIndex("by_campaign_status", q => q.eq("campaignId", args.campaignId).eq("status", args.status!))
      : ctx.db.query("campaignRecipients").withIndex("by_campaign_contact", q => q.eq("campaignId", args.campaignId))
    ).paginate(args.paginationOpts);
    return {
      ...page,
      page: await Promise.all(page.page.map(async row => {
        const contact = await ctx.db.get(row.contactId);
        return { ...row, contactName: [contact?.firstName, contact?.lastName].filter(Boolean).join(" ") || null };
      })),
    };
  },
});

/** Recipients who replied (for the Replies list; links go to their conversations). */
export const replies = query({
  args: { businessId: v.id("businesses"), campaignId: v.id("campaigns"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.businessId, "contacts.view");
    await requireCampaign(ctx, args.businessId, args.campaignId);
    const page = await ctx.db.query("campaignRecipients").withIndex("by_campaign_contact", q => q.eq("campaignId", args.campaignId))
      .filter(q => q.neq(q.field("repliedAt"), undefined)).paginate(args.paginationOpts);
    return {
      ...page,
      page: await Promise.all(page.page.map(async row => {
        const conversation = await ctx.db.query("conversations").withIndex("by_business_contact", q => q.eq("businessId", args.businessId).eq("contactId", row.contactId)).first();
        const contact = await ctx.db.get(row.contactId);
        return { contactId: row.contactId, contactName: [contact?.firstName, contact?.lastName].filter(Boolean).join(" ") || null, phone: row.phone, repliedAt: row.repliedAt!, conversationId: conversation?._id ?? null };
      })),
    };
  },
});

export const conversions = query({
  args: { businessId: v.id("businesses"), campaignId: v.id("campaigns"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.businessId, "contacts.view");
    await requireCampaign(ctx, args.businessId, args.campaignId);
    return ctx.db.query("conversions").withIndex("by_campaign", q => q.eq("campaignId", args.campaignId)).order("desc").paginate(args.paginationOpts);
  },
});

/** Campaign lifecycle events, newest first. */
export const timeline = query({
  args: { businessId: v.id("businesses"), campaignId: v.id("campaigns") },
  handler: async (ctx, { businessId, campaignId }) => {
    await requirePermission(ctx, businessId, "contacts.view");
    const campaign = await requireCampaign(ctx, businessId, campaignId);
    const events = [];
    for (const type of ["campaign.launched", "campaign.completed", "campaign.failed"]) {
      const rows = await ctx.db.query("events").withIndex("by_business_type_time", q => q.eq("businessId", businessId).eq("type", type).gte("at", campaign.createdAt)).take(200);
      events.push(...rows.filter(row => row.campaignId === campaignId).map(row => ({ type: row.type, at: row.at, summary: row.summary })));
    }
    return events.sort((a, b) => b.at - a.at);
  },
});

/** For pickers (e.g. the segment rule "replied to campaign"): recent campaigns that sent something. */
export const listForPicker = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    await requirePermission(ctx, businessId, "contacts.view");
    const rows = await ctx.db.query("campaigns").withIndex("by_business_created", q => q.eq("businessId", businessId)).order("desc").take(200);
    return rows.filter(row => row.launchedAt !== undefined).slice(0, 100).map(row => ({ _id: row._id, name: row.name, goal: row.goal, status: row.status, launchedAt: row.launchedAt }));
  },
});
