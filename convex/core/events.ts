import type { Value } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { fail } from "../lib/errors";
import { dayKey, dayRange, zonedParts } from "../lib/time";
import { CAMPAIGN_ACTIVITY, statsDimension } from "../lib/statsScope";
import type { ChannelType } from "../schema/_shared";
import { withoutUndefined } from "./tenancy";
import { matchTriggers } from "../automations/lib";
import { enqueueWebhookDeliveries } from "../integrations/lib";

// Spec §5.4 (K8, K9): every meaningful action appends to `events` and increments sharded
// daily rollups in `statsDaily`. Analytics reads rollups, never raw messages.

export const NUM_SHARDS = 4;
export const ALL_DIM = "all";

export type EventType =
  | "contact.created" | "enquiry.created" | "message.inbound"
  | "message.sent" | "message.delivered" | "message.read" | "message.failed"
  | "campaign.launched" | "campaign.completed" | "campaign.failed"
  | "conversation.first_response" | "conversation.closed" | "conversation.assigned"
  | "conversion.recorded" | "contact.opted_out" | "capture.scanned"
  | "automation.entered" | "automation.completed"
  | "template.status_changed" | "channel.status_changed" | "import.completed" | "member.invited" | "task.completed";

/**
 * Rollup inputs that have no column on `events`. Emitters put them in `metadata`;
 * other metadata keys are stored but ignored by the rollups.
 */
export type EventMetadata = {
  lifecycleStage?: string;   // contact.created: leads_new when "new_lead" | "lead"
  isReply?: boolean;         // message.inbound: an outbound went to the contact in the previous 7 days
  attributedSendAt?: number;
  segmentId?: string;        // message.inbound replies, conversion.recorded
  reason?: string;           // message.failed: FailureReason
  strategy?: string;         // campaign.launched: channelStrategy
  goal?: string;             // campaign.launched, conversion.recorded: campaignGoal
  assigneeUserId?: string;   // conversation.first_response / closed, conversion.recorded
  conversionType?: string;   // conversion.recorded: booking | quote | sale | visit | other
  reactivation?: boolean;    // conversion.recorded
  kind?: string;             // capture.scanned: captureLinks.kind
  firstInbound?: boolean;    // message.inbound: the conversation's first inbound message (automation trigger filter)
  resumedRun?: boolean;      // message.inbound: consumed by an automation waiting for a reply (no new trigger)
  [key: string]: Value | undefined;
};

export type EventInput = {
  businessId: Id<"businesses">; type: EventType; at?: number; summary: string; showInFeed?: boolean;
  contactId?: Id<"contacts">; conversationId?: Id<"conversations">; campaignId?: Id<"campaigns">;
  automationId?: Id<"automations">; messageId?: Id<"messages">; captureLinkId?: Id<"captureLinks">;
  actorUserId?: string; channel?: ChannelType; source?: string;
  value?: number; // cost / revenue in minor units, durations in ms
  metadata?: EventMetadata;
};

export type Rollup = { metric: string; dims: string[]; count: number; sum: number };

const dim = (name: string, value: Value | undefined) =>
  value === undefined || value === null || value === "" ? [] : [`${name}:${String(value)}`];

/** The §5.4 rollup table as a pure function. Every rollup also writes dim `all` (added by bumpStat). */
export function rollupsFor(event: EventInput): Rollup[] {
  const meta = event.metadata ?? {};
  const value = event.value ?? 0;
  const one = (metric: string, dims: string[], sum = 0): Rollup => ({ metric, dims, count: 1, sum });
  const channel = dim("channel", event.channel);
  const campaign = dim("campaign", event.campaignId);
  const automation = dim("automation", event.automationId);
  const assignee = dim("assignee", meta.assigneeUserId);
  switch (event.type) {
    case "contact.created": {
      const source = dim("source", event.source);
      const lead = meta.lifecycleStage === "new_lead" || meta.lifecycleStage === "lead";
      return [one("contacts_new", source), ...(lead ? [one("leads_new", [...source, ...channel])] : [])];
    }
    case "enquiry.created":
      return [one("enquiries_new", [...channel, ...dim("source", event.source)])];
    case "message.inbound":
      return [
        one("messages_inbound", channel),
        ...(meta.isReply ? [one("replies", [...channel, ...campaign, ...automation, ...dim("segment", meta.segmentId)])] : []),
      ];
    case "message.sent":
    case "message.delivered":
    case "message.read":
    case "message.failed": {
      const status = event.type.slice("message.".length);
      const rollups = [one(`messages_${status}`, [...channel, ...campaign, ...automation, ...(status === "failed" ? dim("reason", meta.reason) : [])])];
      // Cost is recorded once per message, when the provider accepts it.
      if (status === "sent" && value > 0) rollups.push({ metric: "cost", dims: [...channel, ...campaign], count: 1, sum: value });
      return rollups;
    }
    case "campaign.launched":
      return [one("campaigns_sent", [...dim("channel", meta.strategy), ...dim("goal", meta.goal)])];
    case "conversation.first_response":
      return [one("first_response", [...assignee, ...channel], value)];
    case "conversation.closed":
      return [one("conversations_closed", [...assignee, ...channel]), one("resolution", [...assignee, ...channel], value)];
    case "conversion.recorded": {
      const dims = [
        ...channel, ...campaign, ...automation, ...dim("source", event.source), ...assignee,
        ...dim("type", meta.conversionType), ...dim("goal", meta.goal), ...dim("segment", meta.segmentId),
      ];
      return [one("conversions", dims), one("revenue", dims, value), ...(meta.reactivation ? [one("reactivated", channel)] : [])];
    }
    case "contact.opted_out":
      return [one("opt_outs", [...channel, ...campaign])];
    case "capture.scanned":
      return [one("capture_scans", [...dim("link", event.captureLinkId), ...dim("kind", meta.kind)])];
    case "automation.entered":
      return [one("automation_entered", [...automation, ...channel])];
    case "automation.completed":
      return [one("automation_completed", [...automation, ...channel])];
    default:
      return [];
  }
}

async function businessTimezone(ctx: QueryCtx | MutationCtx, businessId: Id<"businesses">) {
  const business = await ctx.db.get(businessId);
  if (!business) fail("NOT_FOUND", "This workspace no longer exists.");
  return business.timezone;
}

/**
 * Appends the event and applies its rollups in the same transaction.
 * Then matches automation triggers (A3.1) and queues outbound webhook deliveries (A3.6).
 */
export async function recordEvent(ctx: MutationCtx, event: EventInput): Promise<Id<"events">> {
  const at = event.at ?? Date.now();
  const contact = event.contactId ? await ctx.db.get(event.contactId) : null;
  const sample = contact?.businessId === event.businessId && contact.isSample && contact.source === "sample";
  const conversation = event.conversationId && !contact?.branchId ? await ctx.db.get(event.conversationId) : null;
  const branchId = contact?.businessId === event.businessId && contact.branchId
    ? contact.branchId
    : conversation?.businessId === event.businessId ? conversation.branchId : undefined;
  const eventId = await ctx.db.insert("events", {
    businessId: event.businessId, branchId, type: event.type, at, summary: event.summary, showInFeed: !sample && (event.showInFeed ?? false),
    contactId: event.contactId, conversationId: event.conversationId, campaignId: event.campaignId,
    automationId: event.automationId, messageId: event.messageId, captureLinkId: event.captureLinkId,
    actorUserId: event.actorUserId, channel: event.channel, source: event.source, value: event.value,
    metadata: event.metadata === undefined ? undefined : withoutUndefined(event.metadata),
  });
  if (sample) {
    if (event.type !== "contact.created") await matchTriggers(ctx, { ...event, at });
    return eventId;
  }
  const timeZone = await businessTimezone(ctx, event.businessId);
  const day = dayKey(at, timeZone);
  const campaign = event.campaignId && (["message.sent", "message.delivered", "message.inbound"].includes(event.type))
    ? await ctx.db.get(event.campaignId)
    : null;
  for (const rollup of rollupsFor(event)) {
    const groups = homeGroups(event, rollup, campaign?.businessId === event.businessId ? campaign : null, at, timeZone);
    const dimensions = [...rollup.dims, ...groups];
    if (event.channel) {
      for (const name of groups) dimensions.push(statsDimension(name, { channel: event.channel }));
    }
    if (branchId) {
      for (const name of [ALL_DIM, ...dimensions]) dimensions.push(statsDimension(name, { branchId }));
      // The branch + channel total is distinct from the channel-filtered groups.
      if (event.channel && !dimensions.includes(statsDimension(`channel:${event.channel}`, { branchId }))) {
        dimensions.push(statsDimension(`channel:${event.channel}`, { branchId }));
      }
    }
    await bumpStatForDay(ctx, event.businessId, rollup.metric, dimensions, day, rollup.count, rollup.sum);
  }
  await matchTriggers(ctx, { ...event, at });
  await enqueueWebhookDeliveries(ctx, eventId, { ...event, at });
  return eventId;
}

function homeGroups(event: EventInput, rollup: Rollup, campaign: Doc<"campaigns"> | null, at: number, timeZone: string) {
  const groups: string[] = [];
  if (rollup.metric === "leads_new" || rollup.metric === "enquiries_new") groups.push(...dim("source", event.source));
  if (event.campaignId && ["messages_sent", "messages_delivered", "replies", "conversions", "opt_outs", "cost"].includes(rollup.metric))
    groups.push(CAMPAIGN_ACTIVITY, ...dim("campaign", event.campaignId));
  if (rollup.metric === "messages_delivered") groups.push(...dim("segment", campaign?.audience.segmentId));
  for (const value of rollup.dims) {
    if (/^(source|assignee|type|automation|segment):/.test(value)) groups.push(value);
  }
  if (rollup.metric === "conversions" || rollup.metric === "revenue")
    groups.push(...dim("assignee", event.metadata?.assigneeUserId ?? "unassigned"));
  if (rollup.metric === "revenue" && typeof event.metadata?.currency === "string") {
    const currency = "currency:" + event.metadata.currency;
    groups.push(currency);
    for (const key of new Set([...rollup.dims, ...groups])) {
      if (/^(campaign|automation|source|assignee|type):/.test(key) && key !== CAMPAIGN_ACTIVITY)
        groups.push(currency + "|" + key);
    }
  }
  if (rollup.metric === "messages_sent" || rollup.metric === "replies") {
    groups.push(...dim("segment", campaign?.audience.segmentId), ...dim("goal", campaign?.goal));
    const sentAt = rollup.metric === "messages_sent" ? at : event.metadata?.attributedSendAt;
    if (sentAt !== undefined) groups.push(...dim("hour", zonedParts(sentAt, timeZone).hour));
  }
  return groups;
}

const shard = () => Math.floor(Math.random() * NUM_SHARDS);

async function bumpStatForDay(
  ctx: MutationCtx, businessId: Id<"businesses">, metric: string, dims: string[], day: string, count: number, sum: number,
) {
  const s = shard();
  for (const value of new Set([ALL_DIM, ...dims])) {
    const row = await ctx.db.query("statsDaily")
      .withIndex("by_key", q => q.eq("businessId", businessId).eq("metric", metric).eq("dim", value).eq("day", day).eq("shard", s))
      .first();
    const homeGroup = metric === "messages_sent" || metric === "replies"
      ? /^(?:.*\|)?(?:segment|goal|hour):(?=[^|]+$)/.exec(value)?.[0]
      : undefined;
    if (row) await ctx.db.patch(row._id, { count: row.count + count, sum: row.sum + sum, ...(homeGroup ? { homeGroup } : {}) });
    else await ctx.db.insert("statsDaily", { businessId, metric, dim: value, day, shard: s, count, sum, homeGroup });
  }
}

/** Increments one metric for dim `all` and each of `dims` (default day: today in the business time zone; count 1, sum 0). */
export async function bumpStat(ctx: MutationCtx, args: {
  businessId: Id<"businesses">; metric: string; dims: string[]; day?: string; count?: number; sum?: number;
}): Promise<void> {
  const day = args.day ?? dayKey(Date.now(), await businessTimezone(ctx, args.businessId));
  await bumpStatForDay(ctx, args.businessId, args.metric, args.dims, day, args.count ?? 1, args.sum ?? 0);
}

/** One entry per day from `fromDay` to `toDay` inclusive (zeros included), shards summed. Ranges are capped at 400 days. */
export async function readStats(ctx: QueryCtx | MutationCtx, args: {
  businessId: Id<"businesses">; metric: string; dim: string; fromDay: string; toDay: string;
}): Promise<Array<{ day: string; count: number; sum: number }>> {
  const days = dayRange(args.fromDay, args.toDay);
  const totals = new Map(days.map(day => [day, { day, count: 0, sum: 0 }]));
  if (days.length === 0) return [];
  const rows = await ctx.db.query("statsDaily")
    .withIndex("by_key", q => q.eq("businessId", args.businessId).eq("metric", args.metric).eq("dim", args.dim)
      .gte("day", args.fromDay).lte("day", args.toDay))
    .collect();
  for (const row of rows) {
    const total = totals.get(row.day);
    if (total) {
      total.count += row.count;
      total.sum += row.sum;
    }
  }
  return days.map(day => totals.get(day)!);
}

/** Adds `counts` to one random shard of the entity's counters (campaign, automation, template, capture link, segment). */
export async function bumpEntityStat(ctx: MutationCtx, args: {
  businessId: Id<"businesses">; entityType: Doc<"entityStatShards">["entityType"]; entityId: string; counts: Record<string, number>;
}): Promise<void> {
  const s = shard();
  const row = await ctx.db.query("entityStatShards")
    .withIndex("by_entity", q => q.eq("entityType", args.entityType).eq("entityId", args.entityId).eq("shard", s))
    .first();
  if (!row) {
    await ctx.db.insert("entityStatShards", { businessId: args.businessId, entityType: args.entityType, entityId: args.entityId, shard: s, counts: args.counts });
    return;
  }
  const counts = { ...row.counts };
  for (const [key, delta] of Object.entries(args.counts)) counts[key] = (counts[key] ?? 0) + delta;
  await ctx.db.patch(row._id, { counts });
}

/** Sum of all shards for the entity. */
export async function readEntityStats(
  ctx: QueryCtx | MutationCtx, entityType: Doc<"entityStatShards">["entityType"], entityId: string,
): Promise<Record<string, number>> {
  const rows = await ctx.db.query("entityStatShards")
    .withIndex("by_entity", q => q.eq("entityType", entityType).eq("entityId", entityId))
    .collect();
  const totals: Record<string, number> = {};
  for (const row of rows) for (const [key, value] of Object.entries(row.counts)) totals[key] = (totals[key] ?? 0) + value;
  return totals;
}
