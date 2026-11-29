import type { Doc } from "../_generated/dataModel";
import { paginationOptsValidator } from "convex/server";
import { query } from "../_generated/server";
import { v } from "convex/values";
import { requireMember, requirePermission } from "../core/tenancy";
import { can, type Role } from "../core/permissions";
import { channelType } from "../schema/_shared";
import { addDays, startOfDay } from "../lib/time";
import { needsAttention } from "./attention";
import { checkBranch, checkRange, grossVolumeStats, performanceCharts, performanceInsights, summaryCards } from "./stats";

const scope = { businessId: v.id("businesses"), branchId: v.optional(v.id("branches")), channel: v.optional(channelType) };
const range = { ...scope, from: v.string(), to: v.string() };

export const setup = query({
  args: { businessId: v.id("businesses") },
  returns: v.object({
    profile: v.boolean(),
    channel: v.boolean(),
    contacts: v.boolean(),
    launch: v.boolean(),
    team: v.boolean(),
    review: v.boolean(),
  }),
  handler: async (ctx, { businessId }) => {
    const { business } = await requireMember(ctx, businessId);
    const [channels, contact, campaign, automation, invite, members, review] = await Promise.all([
      ctx.db
        .query("channels")
        .withIndex("by_business_type", (q) => q.eq("businessId", businessId))
        .collect(),
      ctx.db
        .query("contacts")
        .withIndex("by_business_setup", (q) =>
          q.eq("businessId", businessId).eq("isSample", false).eq("deletedAt", undefined),
        )
        .first(),
      Promise.all(
        (["running", "completed"] as const).map((status) =>
          ctx.db
            .query("campaigns")
            .withIndex("by_business_status", (q) => q.eq("businessId", businessId).eq("status", status))
            .filter((q) => q.neq(q.field("createdBy"), "system"))
            .first(),
        ),
      ),
      ctx.db
        .query("automations")
        .withIndex("by_business_status", (q) => q.eq("businessId", businessId).eq("status", "active"))
        .first(),
      ctx.db
        .query("invites")
        .withIndex("by_business", (q) => q.eq("businessId", businessId).eq("status", "pending"))
        .first(),
      ctx.db
        .query("businessMembers")
        .withIndex("by_business", (q) => q.eq("businessId", businessId).eq("status", "active"))
        .take(2),
      ctx.db
        .query("automations")
        .withIndex("by_business_status", (q) => q.eq("businessId", businessId).eq("status", "active"))
        .filter((q) =>
          q.or(q.eq(q.field("category"), "review_request"), q.eq(q.field("systemKey"), "review_request")),
        )
        .first(),
    ]);
    return {
      profile: Boolean(business.industry && business.timezone),
      channel: channels.some((c) => c.provider !== "demo" && c.status === "connected"),
      contacts: !!contact,
      launch: campaign.some(Boolean) || !!automation,
      team: !!invite || members.length > 1,
      review: !!review,
    };
  },
});

export const branches = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    await requireMember(ctx, businessId);
    const rows = await ctx.db.query("branches").withIndex("by_business", q => q.eq("businessId", businessId)).collect();
    return rows.filter(row => row.archivedAt === undefined)
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name))
      .map(row => ({ id: row._id, label: row.name }));
  },
});

export const summary = query({
  args: range,
  handler: async (ctx, args) => {
    const { business } = await requirePermission(ctx, args.businessId, "analytics.view");
    const days = await checkRange(ctx, args, business.timezone);
    return summaryCards(ctx, args, days);
  },
});

export const grossVolume = query({
  args: range,
  handler: async (ctx, args) => {
    const { business } = await requirePermission(ctx, args.businessId, "analytics.view");
    const days = await checkRange(ctx, args, business.timezone);
    return grossVolumeStats(ctx, args, days, business.currency);
  },
});

export const charts = query({
  args: range,
  handler: async (ctx, args) => {
    const { business } = await requirePermission(ctx, args.businessId, "analytics.view");
    await checkRange(ctx, args, business.timezone);
    return performanceCharts(ctx, args);
  },
});

export const insights = query({
  args: range,
  handler: async (ctx, args) => {
    const { business } = await requirePermission(ctx, args.businessId, "analytics.view");
    await checkRange(ctx, args, business.timezone);
    return performanceInsights(ctx, args);
  },
});

export const attention = query({
  args: { ...scope, now: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const { business, member } = await requireMember(ctx, args.businessId);
    await checkBranch(ctx, args);
    return needsAttention(ctx, args, business, member.role, Math.min(Date.now(), args.now ?? Date.now()));
  },
});

function eventHref(event: Doc<"events">, role: Role) {
  if (event.type === "template.status_changed" && can(role, "templates.manage")) {
    const id = event.metadata?.templateId;
    return typeof id === "string" ? `/dashboard/templates/${encodeURIComponent(id)}` : "/dashboard/templates";
  }
  if (event.type.startsWith("campaign.") && event.campaignId && can(role, "campaigns.manage"))
    return `/dashboard/campaigns/${event.campaignId}`;
  if (event.conversationId && can(role, "inbox.manage")) return `/dashboard/inbox/${event.conversationId}`;
  if (event.contactId && can(role, "contacts.view")) return `/dashboard/contacts/${event.contactId}`;
  if (event.campaignId && can(role, "campaigns.manage")) return `/dashboard/campaigns/${event.campaignId}`;
  if (event.automationId && can(role, "automations.manage")) return `/dashboard/automations/${event.automationId}`;
  if (event.captureLinkId && can(role, "channels.manage")) return "/dashboard/channels/qr";
  if (event.type === "channel.status_changed" && can(role, "channels.manage")) return "/dashboard/channels";
  if (event.type === "member.invited" && can(role, "team.manage")) return "/dashboard/settings/team";
  if (event.type === "import.completed" && can(role, "contacts.edit")) return "/dashboard/contacts/import";
  return null;
}

export const activity = query({
  args: { ...range, paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const { business, member } = await requireMember(ctx, args.businessId);
    await checkRange(ctx, args, business.timezone);
    const start = startOfDay(args.from, business.timezone);
    const end = startOfDay(addDays(args.to, 1), business.timezone);
    const events = ctx.db.query("events");
    const scoped = args.branchId
      ? events.withIndex("by_branch_feed", q => q.eq("businessId", args.businessId).eq("branchId", args.branchId)
        .eq("showInFeed", true).gte("at", start).lt("at", end))
      : events.withIndex("by_business_feed", q => q.eq("businessId", args.businessId)
        .eq("showInFeed", true).gte("at", start).lt("at", end));
    const filtered = args.channel ? scoped.filter(q => q.eq(q.field("channel"), args.channel)) : scoped;
    const page = await filtered.order("desc").paginate({ ...args.paginationOpts, numItems: Math.min(args.paginationOpts.numItems, 40) });
    return {
      ...page,
      page: page.page.map(event => ({
        id: event._id,
        at: event.at,
        summary: event.summary,
        sample: event.source === "sample",
        href: eventHref(event, member.role),
        type: event.type,
        channel: event.channel ?? null,
        isQr: event.source === "qr",
      })),
    };
  },
});
