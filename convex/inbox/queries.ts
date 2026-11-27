import {
  docValidator,
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server";
import { v } from "convex/values";
import { query, type QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { contactDisplayName } from "../core/contacts";
import { fail } from "../lib/errors";
import { MINUTE } from "../lib/time";
import { requirePermission } from "../core/tenancy";
import { readUsage } from "../core/usage";
import { normalizePhone } from "../lib/phone";
import { channelType, lit } from "../schema/_shared";
import schema from "../schema";
import { findDemoChannel, findSendChannel } from "../channels/lib";
import { isDemoProvider } from "../messaging/providers";
import { requireThread } from "./lib";

const businessId = v.id("businesses");
const conversationId = v.id("conversations");
const statusFilter = lit(
  "open",
  "waiting_on_customer",
  "converted",
  "closed",
  "spam",
);
const filter = v.union(
  statusFilter,
  lit("all", "unassigned", "unassigned_open", "mine", "follow_up_due", "sla_breached", "hot_waiting"),
);
const lead = lit(
  "new_lead",
  "hot",
  "warm",
  "cold",
  "customer",
  "vip",
  "at_risk",
);
const pageArgs = {
  businessId,
  conversationId,
  paginationOpts: paginationOptsValidator,
};
const conversationDoc = docValidator(
  "conversations",
  schema.tables.conversations,
);
const contactDoc = docValidator("contacts", schema.tables.contacts);
const tagSummary = v.object({
  id: v.id("tags"),
  name: v.string(),
  color: v.string(),
});
const contactSummary = v.object({
  id: v.id("contacts"),
  name: v.string(),
  phone: v.string(),
  lifecycleStage: schema.tables.contacts.validator.fields.lifecycleStage,
  isSample: v.boolean(),
});
const row = v.object({
  conversation: conversationDoc,
  contact: contactSummary,
  assignee: v.union(v.null(), v.object({ id: v.string(), name: v.string() })),
  tags: v.array(tagSummary),
  extraTags: v.number(),
});
const badgeMax = 100;
const activeStatuses = ["open", "waiting_on_customer", "converted"] as const;

function findRows(
  ctx: QueryCtx,
  args: {
    businessId: Id<"businesses">;
    filter?: string;
    now: number;
    userId: string;
  },
) {
  const { businessId, filter, now, userId } = args;
  const threads = ctx.db.query("conversations");
  if (filter === "unassigned_open")
    return threads.withIndex("by_business_assignee_status_unread", q =>
      q.eq("businessId", businessId).eq("assigneeUserId", null).eq("status", "open"));
  if (filter === "unassigned" || filter === "mine")
    return threads
      .withIndex("by_business_assignee_last", (q) =>
        q
          .eq("businessId", businessId)
          .eq("assigneeUserId", filter === "mine" ? userId : null),
      )
      .filter((q) =>
        q.and(
          q.neq(q.field("status"), "closed"),
          q.neq(q.field("status"), "spam"),
        ),
      )
      .order("desc");
  if (filter === "sla_breached" || filter === "hot_waiting")
    return threads
      .withIndex("by_business_needs_reply", q => q.eq("businessId", businessId).eq("needsReply", true))
      .filter(q => q.and(
        q.neq(q.field("status"), "closed"), q.neq(q.field("status"), "spam"),
        filter === "hot_waiting"
          ? q.and(q.gte(q.field("lastInboundAt"), 0), q.lte(q.field("lastInboundAt"), now - 30 * MINUTE))
          : q.and(q.gte(q.field("slaDueAt"), 0), q.lt(q.field("slaDueAt"), now)),
      ));
  if (filter === "follow_up_due")
    return threads
      .withIndex("by_business_follow_up", (q) =>
        q
          .eq("businessId", businessId)
          .gte("followUpAt", 0)
          .lte("followUpAt", now),
      )
      .filter((q) =>
        q.and(
          q.neq(q.field("status"), "closed"),
          q.neq(q.field("status"), "spam"),
        ),
      )
      .order("asc");
  if (filter && filter !== "all")
    return threads
      .withIndex("by_business_status_last", (q) =>
        q
          .eq("businessId", businessId)
          .eq("status", filter as Doc<"conversations">["status"]),
      )
      .order("desc");
  return threads
    .withIndex("by_business_last", (q) => q.eq("businessId", businessId))
    .filter((q) => q.neq(q.field("status"), "spam"))
    .order("desc");
}

function searchTerms(search: string, country: string) {
  const digits = search.replace(/\D/g, "");
  const phone = digits.length >= 3 && /^[\d+\s().-]+$/.test(search);
  return {
    search,
    digits: phone ? digits : "",
    international: phone ? normalizePhone(search, country)?.phone : undefined,
  };
}

function matchesSearch(
  contact: Doc<"contacts">,
  terms: ReturnType<typeof searchTerms>,
) {
  return (
    contact.searchText.includes(terms.search) ||
    (!!terms.digits &&
      (contact.phone.includes(terms.digits) ||
        contact.phone === terms.international))
  );
}

export const list = query({
  args: {
    businessId,
    filter: v.optional(filter),
    branchId: v.optional(v.id("branches")),
    channel: v.optional(channelType),
    lead: v.optional(lead),
    search: v.optional(v.string()),
    now: v.optional(v.number()),
    paginationOpts: paginationOptsValidator,
  },
  returns: paginationResultValidator(row),
  handler: async (ctx, args) => {
    const { user, business } = await requirePermission(
      ctx,
      args.businessId,
      "inbox.manage",
    );
    if (args.branchId) {
      const branch = await ctx.db.get(args.branchId);
      if (branch?.businessId !== args.businessId || branch.archivedAt !== undefined)
        fail("NOT_FOUND", "This branch is unavailable.");
    }
    const now = Math.min(args.now ?? Date.now(), Date.now());
    const terms = searchTerms(
      args.search?.trim().slice(0, 120).toLowerCase() ?? "",
      business.country,
    );
    const page = await findRows(ctx, {
      ...args,
      now,
      userId: user._id,
    }).paginate({
      ...args.paginationOpts,
      numItems: Math.min(60, args.paginationOpts.numItems),
      maximumRowsRead: Math.min(
        1000,
        args.paginationOpts.maximumRowsRead ?? 1000,
      ),
    });
    const rows = await Promise.all(
      page.page.map(async (conversation) => {
        if (args.channel && conversation.lastChannel !== args.channel)
          return null;
        const contact = await ctx.db.get(conversation.contactId);
        if (
          !contact ||
          contact.businessId !== args.businessId ||
          contact.deletedAt !== undefined ||
          (args.branchId !== undefined && (conversation.branchId ?? contact.branchId) !== args.branchId) ||
          (args.filter === "hot_waiting" && (conversation.leadTemperature ?? contact.leadTemperature) !== "hot") ||
          !matchesSearch(contact, terms)
        )
          return null;
        if (
          args.lead &&
          args.lead !== contact.lifecycleStage &&
          args.lead !==
            (conversation.leadTemperature ?? contact.leadTemperature)
        )
          return null;
        const [assignment, tags] = await Promise.all([
          conversation.assigneeUserId
            ? ctx.db
                .query("businessMembers")
                .withIndex("by_business_user", (q) =>
                  q
                    .eq("businessId", args.businessId)
                    .eq("userId", conversation.assigneeUserId!),
                )
                .first()
            : null,
          Promise.all(contact.tagIds.slice(0, 2).map((id) => ctx.db.get(id))),
        ]);
        return {
          conversation,
          contact: {
            id: contact._id,
            name:
              contact.firstName || contact.lastName
                ? contactDisplayName(contact)
                : contact.phone,
            phone: contact.phone,
            lifecycleStage: contact.lifecycleStage,
            isSample: contact.isSample,
          },
          assignee: assignment
            ? { id: assignment.userId, name: assignment.name }
            : null,
          tags: tags.flatMap((tag) =>
            tag?.businessId === args.businessId
              ? [{ id: tag._id, name: tag.name, color: tag.color }]
              : [],
          ),
          extraTags: Math.max(0, contact.tagIds.length - 2),
        };
      }),
    );
    return { ...page, page: rows.filter((item) => item !== null) };
  },
});

async function badgeCount(ctx: QueryCtx, rows: Doc<"conversations">[]) {
  const contacts = await Promise.all(
    rows.map((row) => ctx.db.get(row.contactId)),
  );
  return Math.min(
    badgeMax,
    contacts.filter(
      (contact, index) =>
        contact?.businessId === rows[index].businessId &&
        contact.deletedAt === undefined,
    ).length,
  );
}

export const counts = query({
  args: { businessId, now: v.optional(v.number()) },
  returns: v.object({
    unassigned: v.number(),
    mineUnread: v.number(),
    slaBreached: v.number(),
  }),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(
      ctx,
      args.businessId,
      "inbox.manage",
    );
    const now = Math.min(args.now ?? Date.now(), Date.now());
    const byAssignee = (id: string | null, onlyUnread: boolean) =>
      Promise.all(
        activeStatuses.map((status) =>
          ctx.db
            .query("conversations")
            .withIndex("by_business_assignee_status_unread", (q) => {
              const range = q
                .eq("businessId", args.businessId)
                .eq("assigneeUserId", id)
                .eq("status", status);
              return onlyUnread ? range.gt("unreadCount", 0) : range;
            })
            .order("desc")
            .take(badgeMax),
        ),
      ).then((pages) => pages.flat());

    const [unassigned, unread, overdue] = await Promise.all([
      byAssignee(null, false),
      byAssignee(user._id, true),
      Promise.all(
        activeStatuses.map((status) =>
          ctx.db
            .query("conversations")
            .withIndex("by_business_status_sla", (q) =>
              q
                .eq("businessId", args.businessId)
                .eq("status", status)
                .eq("needsReply", true)
                .gte("slaDueAt", 0)
                .lt("slaDueAt", now),
            )
            .order("desc")
            .take(badgeMax),
        ),
      ).then((pages) => pages.flat()),
    ]);
    const [unassignedCount, mineUnread, slaBreached] = await Promise.all(
      [unassigned, unread, overdue].map((rows) => badgeCount(ctx, rows)),
    );
    return { unassigned: unassignedCount, mineUnread, slaBreached };
  },
});

const message = v.object({
  ...docValidator("messages", schema.tables.messages).fields,
  mediaUrl: v.optional(v.string()),
  sourceLabel: v.optional(v.string()),
  authorName: v.optional(v.string()),
  demo: v.boolean(),
});

export const messages = query({
  args: pageArgs,
  returns: paginationResultValidator(message),
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.businessId, "inbox.manage");
    const { conversation } = await requireThread(
      ctx,
      args.businessId,
      args.conversationId,
    );
    const page = await ctx.db
      .query("messages")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", conversation._id),
      )
      .filter((q) =>
        q.and(
          q.eq(q.field("businessId"), args.businessId),
          q.eq(q.field("contactId"), conversation.contactId),
        ),
      )
      .order("desc")
      .paginate({
        ...args.paginationOpts,
        numItems: Math.min(80, args.paginationOpts.numItems),
      });
    const rows = await Promise.all(
      page.page.map(async (item) => {
        const [campaign, automation, author, channel, mediaUrl] =
          await Promise.all([
            item.campaignId ? ctx.db.get(item.campaignId) : null,
            item.automationId ? ctx.db.get(item.automationId) : null,
            item.sentByUserId
              ? ctx.db
                  .query("businessMembers")
                  .withIndex("by_business_user", (q) =>
                    q
                      .eq("businessId", args.businessId)
                      .eq("userId", item.sentByUserId!),
                  )
                  .first()
              : null,
            item.channelId ? ctx.db.get(item.channelId) : null,
            item.media ? ctx.storage.getUrl(item.media.storageId) : null,
          ]);
        return {
          ...item,
          mediaUrl: mediaUrl ?? undefined,
          authorName: author?.name,
          sourceLabel:
            campaign?.businessId === args.businessId
              ? campaign.name
              : automation?.businessId === args.businessId
                ? automation.name
                : undefined,
          demo:
            channel?.businessId === args.businessId &&
            isDemoProvider(channel.provider),
        };
      }),
    );
    return { ...page, page: rows };
  },
});

export const aiContext = query({
  args: { businessId, conversationId },
  handler: async (ctx, args) => {
    const { business } = await requirePermission(ctx, args.businessId, "inbox.manage");
    const { conversation, contact } = await requireThread(ctx, args.businessId, args.conversationId);
    const recent = await ctx.db.query("messages")
      .withIndex("by_conversation", q => q.eq("conversationId", conversation._id))
      .order("desc")
      .take(30);

    const messages = recent.reverse().flatMap(message => {
      if (message.businessId !== args.businessId || message.contactId !== contact._id ||
        message.kind === "note" || message.kind === "system" || message.direction === "internal") return [];
      if (message.direction === "outbound" && !["sent", "delivered", "read"].includes(message.status)) return [];
      const text = message.body.trim().slice(0, 1000);
      return text ? [{ direction: message.direction, text }] : [];
    });

    return {
      businessName: business.name,
      timezone: business.timezone,
      conversation: {
        channel: conversation.lastChannel,
        status: conversation.status,
        assigned: conversation.assigneeUserId !== null,
        followUpScheduled: conversation.followUpAt !== undefined,
      },
      contact: {
        firstName: contact.firstName?.slice(0, 80),
        lastName: contact.lastName?.slice(0, 80),
        preferredService: contact.preferredService?.slice(0, 160),
        leadDate: contact.leadDate,
        leadBudget: contact.leadBudget,
      },
      messages,
    };
  },
});

const channelSummary = v.object({
  id: v.id("channels"),
  type: channelType,
  name: v.string(),
  demo: v.boolean(),
  twoWay: v.boolean(),
});
export const contactPanel = query({
  args: { businessId, conversationId },
  returns: v.object({
    conversation: conversationDoc,
    contact: contactDoc,
    tags: v.array(tagSummary),
    notes: v.array(docValidator("contactNotes", schema.tables.contactNotes)),
    tasks: v.array(docValidator("tasks", schema.tables.tasks)),
    timeline: v.array(docValidator("events", schema.tables.events)),
    conversions: v.array(
      docValidator("conversions", schema.tables.conversions),
    ),
    campaign: v.union(
      v.null(),
      v.object({ id: v.id("campaigns"), name: v.string() }),
    ),
    activeRun: v.union(
      v.null(),
      docValidator("automationRuns", schema.tables.automationRuns),
    ),
    channels: v.array(channelSummary),
    smsCreditsAvailable: v.number(),
  }),
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.businessId, "inbox.manage");
    const { conversation, contact } = await requireThread(
      ctx,
      args.businessId,
      args.conversationId,
    );
    const findChannel = contact.isSample ? findDemoChannel : findSendChannel;
    const [
      tags,
      notes,
      tasks,
      timeline,
      conversions,
      campaign,
      activeRun,
      whatsapp,
      sms,
      usage,
    ] = await Promise.all([
      Promise.all(contact.tagIds.map((id) => ctx.db.get(id))),
      ctx.db
        .query("contactNotes")
        .withIndex("by_contact", (q) => q.eq("contactId", contact._id))
        .order("desc")
        .take(30),
      ctx.db
        .query("tasks")
        .withIndex("by_contact", (q) => q.eq("contactId", contact._id))
        .filter((q) => q.eq(q.field("status"), "open"))
        .take(30),
      ctx.db
        .query("events")
        .withIndex("by_contact_time", (q) => q.eq("contactId", contact._id))
        .order("desc")
        .take(30),
      ctx.db
        .query("conversions")
        .withIndex("by_contact", (q) => q.eq("contactId", contact._id))
        .order("desc")
        .take(10),
      contact.lastCampaignId ? ctx.db.get(contact.lastCampaignId) : null,
      conversation.activeAutomationRunId
        ? ctx.db.get(conversation.activeAutomationRunId)
        : null,
      findChannel(ctx, args.businessId, "whatsapp"),
      findChannel(ctx, args.businessId, "sms"),
      readUsage(ctx, args.businessId, { period: false }),
    ]);
    return {
      conversation,
      contact,
      tags: tags.flatMap((tag) =>
        tag?.businessId === args.businessId
          ? [{ id: tag._id, name: tag.name, color: tag.color }]
          : [],
      ),
      notes: notes.filter((item) => item.businessId === args.businessId),
      tasks: tasks.filter((item) => item.businessId === args.businessId),
      timeline: timeline.filter((item) => item.businessId === args.businessId),
      conversions: conversions.filter(
        (item) => item.businessId === args.businessId,
      ),
      campaign:
        campaign?.businessId === args.businessId
          ? { id: campaign._id, name: campaign.name }
          : null,
      activeRun:
        activeRun?.businessId === args.businessId &&
        activeRun.contactId === contact._id
          ? activeRun
          : null,
      channels: [whatsapp, sms].flatMap((channel) =>
        channel
          ? [
              {
                id: channel._id,
                type: channel.type,
                name: channel.displayName,
                demo: isDemoProvider(channel.provider),
                twoWay: channel.capabilities.twoWay,
              },
            ]
          : [],
      ),
      smsCreditsAvailable: Math.max(
        0,
        usage.smsCreditBalance - usage.smsCreditsReserved,
      ),
    };
  },
});
