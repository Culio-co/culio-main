import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { recordEvent } from "../core/events";
import { notifyTeam } from "../core/hooks";
import { audit } from "../core/tenancy";
import { isAppError } from "../lib/errors";
import { MINUTE, SECOND } from "../lib/time";
import { enqueueMessage } from "../messaging/lib";
import { isDemoProvider } from "../messaging/providers";
import { markMessageFailed } from "../messaging/status";
import type { ChannelType, FailureReason } from "../schema/_shared";
import { iterateSegment } from "../segments/lib";
import {
  bumpCampaign, campaignStats, hasFallback, loadPlanContext, planRecipient, releaseCampaignCredits, reserveForLaunch,
  sendArgsFor, sendRate, STRATEGY_CHANNELS, validateForLaunch, type Campaign, type Estimate, type PlanContext,
} from "./lib";

// Spec §7.5 fan-out: materialize (200 per step) → dispatch (50 per step, rate-limited) →
// fallback sweeps → completion check. Every step is a small scheduled mutation (K10) and
// stops as soon as the campaign is no longer running. No crons: each step schedules the next.

export const MATERIALIZE_STEP = 200;
export const DISPATCH_BATCH = 50;
export const SWEEP_BATCH = 100;
const COMPLETE_POLL_MS = 5 * MINUTE;
/** First-channel failures that rule out a fallback on the other channel. */
const NO_FALLBACK: FailureReason[] = ["opted_out", "no_consent", "contact_deleted", "cancelled", "plan_limit"];

/** Starts sending: reserves credits, marks the campaign running, emits `campaign.launched`, audits, starts materialize. */
export async function beginSending(ctx: MutationCtx, campaign: Campaign, plan: PlanContext, estimate: Estimate, actorUserId?: string) {
  const reserved = await reserveForLaunch(ctx, plan, estimate);
  const now = Date.now();
  const { exact, ...stored } = estimate;
  void exact;
  await ctx.db.patch(campaign._id, {
    status: "running", launchedAt: now, creditsReserved: reserved, estimate: stored, failureDetail: undefined,
    audience: { ...campaign.audience, contactCount: estimate.audience }, updatedAt: now,
  });
  await recordEvent(ctx, {
    businessId: campaign.businessId, type: "campaign.launched", at: now, showInFeed: true, campaignId: campaign._id, actorUserId,
    summary: `Campaign "${campaign.name}" launched to about ${estimate.whatsappReachable + estimate.smsReachable} contacts.`,
    metadata: { strategy: campaign.channelStrategy, goal: campaign.goal },
  });
  await audit(ctx, {
    businessId: campaign.businessId, actorType: actorUserId ? "user" : "system", actorUserId, action: "campaign.launched", entityType: "campaign",
    entityId: campaign._id, summary: `Launched campaign "${campaign.name}".`, metadata: { audience: estimate.audience, smsCreditsReserved: reserved },
  });
  await ctx.scheduler.runAfter(0, internal.campaigns.internal.materialize, { campaignId: campaign._id, cursor: null });
}

/** Plans recipients page by page: `pending` with a channel, or `skipped` with the reason. */
export const materialize = internalMutation({
  args: { campaignId: v.id("campaigns"), cursor: v.union(v.string(), v.null()) },
  returns: v.null(),
  handler: async (ctx, { campaignId, cursor }) => {
    const campaign = await ctx.db.get(campaignId);
    if (!campaign || campaign.status !== "running") return null;
    const plan = await loadPlanContext(ctx, campaign);
    const now = Date.now();
    let planned = 0;
    let skipped = 0;
    let next: { cursor: string; done: boolean };
    const decide = async (contact: Doc<"contacts"> | null) => contact && contact.deletedAt === undefined
      ? planRecipient(ctx, plan, contact) : { ok: false as const, reason: "contact_deleted" as const };

    if (campaign.audience.type === "contacts") {
      const page = await ctx.db.query("campaignRecipients").withIndex("by_campaign_contact", q => q.eq("campaignId", campaignId))
        .paginate({ cursor, numItems: MATERIALIZE_STEP });
      for (const row of page.page) {
        if (row.status !== "pending" || row.channel !== undefined) continue;
        const result = await decide(await ctx.db.get(row.contactId));
        if (result.ok) {
          await ctx.db.patch(row._id, { channel: result.channel, updatedAt: now });
          planned++;
        } else {
          await ctx.db.patch(row._id, { status: "skipped", skipReason: result.reason, updatedAt: now });
          skipped++;
        }
      }
      next = { cursor: page.continueCursor, done: page.isDone };
    } else {
      const segment = campaign.audience.segmentId ? await ctx.db.get(campaign.audience.segmentId) : null;
      if (!segment) {
        await failCampaign(ctx, campaign, "The campaign's segment no longer exists.");
        return null;
      }
      const page = await iterateSegment(ctx, segment, cursor, MATERIALIZE_STEP);
      for (const contactId of page.contactIds) {
        const existing = await ctx.db.query("campaignRecipients").withIndex("by_campaign_contact", q => q.eq("campaignId", campaignId).eq("contactId", contactId)).first();
        if (existing) continue;
        const contact = await ctx.db.get(contactId);
        const result = await decide(contact);
        await ctx.db.insert("campaignRecipients", {
          businessId: campaign.businessId, campaignId, contactId, phone: contact?.phone ?? "", updatedAt: now,
          ...(result.ok ? { status: "pending" as const, channel: result.channel } : { status: "skipped" as const, skipReason: result.reason }),
        });
        if (result.ok) planned++;
        else skipped++;
      }
      next = page;
    }
    if (planned + skipped > 0) await bumpCampaign(ctx, campaign, { queued: planned, skipped });
    if (!next.done) await ctx.scheduler.runAfter(0, internal.campaigns.internal.materialize, { campaignId, cursor: next.cursor });
    else await ctx.scheduler.runAfter(0, internal.campaigns.internal.dispatch, { campaignId });
    return null;
  },
});

/** Enqueues up to 50 pending recipients, spaced by the channel's send rate, then reschedules itself. */
export const dispatch = internalMutation({
  args: { campaignId: v.id("campaigns") },
  returns: v.null(),
  handler: async (ctx, { campaignId }) => {
    const campaign = await ctx.db.get(campaignId);
    if (!campaign || campaign.status !== "running") return null;
    const rows = await ctx.db.query("campaignRecipients").withIndex("by_campaign_status", q => q.eq("campaignId", campaignId).eq("status", "pending")).take(DISPATCH_BATCH);
    const fallback = hasFallback(campaign);
    const fallbackMs = campaign.fallbackAfterMinutes * MINUTE;
    if (rows.length === 0) {
      await ctx.scheduler.runAfter((fallback ? fallbackMs : 0) + 5 * SECOND, internal.campaigns.internal.completeCheck, { campaignId });
      return null;
    }
    const plan = await loadPlanContext(ctx, campaign);
    const first = STRATEGY_CHANNELS[campaign.channelStrategy][0];
    const index: Record<ChannelType, number> = { whatsapp: 0, sms: 0 };
    const now = Date.now();
    let windowMs = 0;
    let failed = 0;
    for (const row of rows) {
      const channel = row.channel ?? first;
      const offset = Math.round((index[channel]++ * 1000) / sendRate(channel, isDemoProvider(plan.channels[channel]?.provider)));
      windowMs = Math.max(windowMs, offset);
      const result = await enqueueMessage(ctx, { ...(await sendArgsFor(ctx, plan, row.contactId, channel)), scheduledFor: now + offset });
      const fallbackDueAt = fallback && channel === first ? (result.ok ? result.deferredUntil ?? now + offset : now) + fallbackMs : undefined;
      if (result.ok) {
        await ctx.db.patch(row._id, { status: "queued", channel, messageId: result.messageId, fallbackDueAt, updatedAt: now });
      } else {
        failed++;
        await ctx.db.patch(row._id, {
          status: "failed", channel, skipReason: result.reason, messageId: result.messageId, updatedAt: now,
          fallbackDueAt: fallbackDueAt !== undefined && !NO_FALLBACK.includes(result.reason) ? fallbackDueAt : undefined,
        });
      }
    }
    if (failed > 0) await bumpCampaign(ctx, campaign, { failed });
    const batchEnd = windowMs + SECOND;
    await ctx.scheduler.runAfter(batchEnd, internal.campaigns.internal.dispatch, { campaignId });
    if (fallback) await ctx.scheduler.runAfter(batchEnd + fallbackMs, internal.campaigns.internal.fallbackSweep, { campaignId });
    return null;
  },
});

/**
 * Sends the second-channel message to recipients whose first message failed or was not
 * delivered by `fallbackDueAt`. Each due row is handled once (its fallbackDueAt is cleared).
 */
export const fallbackSweep = internalMutation({
  args: { campaignId: v.id("campaigns") },
  returns: v.null(),
  handler: async (ctx, { campaignId }) => {
    const campaign = await ctx.db.get(campaignId);
    if (!campaign || campaign.status !== "running") return null;
    const now = Date.now();
    const due = await ctx.db.query("campaignRecipients")
      .withIndex("by_campaign_fallback", q => q.eq("campaignId", campaignId).gte("fallbackDueAt", 0).lte("fallbackDueAt", now)).take(SWEEP_BATCH);
    if (due.length === 0) return null;
    const plan = await loadPlanContext(ctx, campaign);
    const [first, second] = STRATEGY_CHANNELS[campaign.channelStrategy];
    let sent = 0;
    for (const row of due) {
      const eligible = second && row.channel === first && row.fallbackMessageId === undefined &&
        (row.status === "queued" || row.status === "sent" || (row.status === "failed" && !NO_FALLBACK.includes(row.skipReason!)));
      if (!eligible) {
        await ctx.db.patch(row._id, { fallbackDueAt: undefined });
        continue;
      }
      const result = await enqueueMessage(ctx, await sendArgsFor(ctx, plan, row.contactId, second));
      if (!result.ok) {
        await ctx.db.patch(row._id, { fallbackDueAt: undefined, ...(row.status === "failed" ? {} : { updatedAt: now }) });
        continue;
      }
      await ctx.db.patch(row._id, { status: "queued", channel: second, fallbackMessageId: result.messageId, fallbackDueAt: undefined, skipReason: undefined, updatedAt: now });
      sent++;
      // A first message that never left (e.g. deferred) must not go out after its fallback.
      const firstMessage = row.messageId ? await ctx.db.get(row.messageId) : null;
      if (firstMessage?.status === "queued") await markMessageFailed(ctx, firstMessage, "cancelled", "Replaced by the fallback message.");
    }
    if (sent > 0) await bumpCampaign(ctx, campaign, { fallbacks: sent });
    if (due.length === SWEEP_BATCH) await ctx.scheduler.runAfter(0, internal.campaigns.internal.fallbackSweep, { campaignId });
    return null;
  },
});

/** Completes the campaign once nothing is pending, queued or awaiting a fallback; releases unused credits. */
export const completeCheck = internalMutation({
  args: { campaignId: v.id("campaigns") },
  returns: v.null(),
  handler: async (ctx, { campaignId }) => {
    const campaign = await ctx.db.get(campaignId);
    if (!campaign || campaign.status !== "running") return null;
    const open = async (status: "pending" | "queued") =>
      ctx.db.query("campaignRecipients").withIndex("by_campaign_status", q => q.eq("campaignId", campaignId).eq("status", status)).first();
    const nextFallback = hasFallback(campaign)
      ? await ctx.db.query("campaignRecipients").withIndex("by_campaign_fallback", q => q.eq("campaignId", campaignId).gte("fallbackDueAt", 0)).first()
      : null;
    if (nextFallback) {
      const at = Math.max(Date.now(), nextFallback.fallbackDueAt!);
      await ctx.scheduler.runAt(at, internal.campaigns.internal.fallbackSweep, { campaignId });
      await ctx.scheduler.runAt(at + 5 * SECOND, internal.campaigns.internal.completeCheck, { campaignId });
      return null;
    }
    if ((await open("pending")) || (await open("queued"))) {
      await ctx.scheduler.runAfter(COMPLETE_POLL_MS, internal.campaigns.internal.completeCheck, { campaignId });
      return null;
    }
    const now = Date.now();
    await ctx.db.patch(campaignId, { status: "completed", completedAt: now, updatedAt: now });
    await releaseCampaignCredits(ctx, campaign);
    const stats = await campaignStats(ctx, campaignId);
    await recordEvent(ctx, {
      businessId: campaign.businessId, type: "campaign.completed", at: now, showInFeed: true, campaignId,
      summary: `Campaign "${campaign.name}" delivered to ${stats.delivered} contact${stats.delivered === 1 ? "" : "s"}.`,
    });
    await notifyTeam(ctx, {
      businessId: campaign.businessId, to: { userIds: [campaign.createdBy] }, type: "campaign_completed",
      title: `"${campaign.name}" finished sending`, href: `/dashboard/campaigns/${campaignId}`, severity: "info",
    });
    return null;
  },
});

async function failCampaign(ctx: MutationCtx, campaign: Campaign, detail: string) {
  const now = Date.now();
  await ctx.db.patch(campaign._id, { status: "failed", failureDetail: detail, updatedAt: now });
  await releaseCampaignCredits(ctx, campaign);
  await recordEvent(ctx, {
    businessId: campaign.businessId, type: "campaign.failed", at: now, showInFeed: true, campaignId: campaign._id,
    summary: `Campaign "${campaign.name}" could not be sent: ${detail}`,
  });
  await notifyTeam(ctx, {
    businessId: campaign.businessId, to: { userIds: [campaign.createdBy] }, type: "campaign_failed",
    title: `"${campaign.name}" could not be sent`, body: detail, href: `/dashboard/campaigns/${campaign._id}`, severity: "warning",
  });
}

/** Launches a scheduled campaign at its time after re-validating; on a validation error it fails with the reason. */
export const launchScheduled = internalMutation({
  args: { campaignId: v.id("campaigns"), scheduledAt: v.number() },
  returns: v.null(),
  handler: async (ctx, { campaignId, scheduledAt }) => {
    const campaign = await ctx.db.get(campaignId);
    if (!campaign || campaign.status !== "scheduled" || campaign.scheduledAt !== scheduledAt) return null;
    try {
      const { plan, estimate } = await validateForLaunch(ctx, campaign);
      await beginSending(ctx, campaign, plan, estimate, campaign.approvedBy ?? campaign.createdBy);
    } catch (error) {
      if (!isAppError(error)) throw error;
      await failCampaign(ctx, campaign, error.data.message);
    }
    return null;
  },
});

/** After a cancel: pending recipients become skipped / cancelled, 200 per step. */
export const cancelPending = internalMutation({
  args: { campaignId: v.id("campaigns") },
  returns: v.null(),
  handler: async (ctx, { campaignId }) => {
    const campaign = await ctx.db.get(campaignId);
    if (!campaign) return null;
    const rows = await ctx.db.query("campaignRecipients").withIndex("by_campaign_status", q => q.eq("campaignId", campaignId).eq("status", "pending")).take(MATERIALIZE_STEP);
    const now = Date.now();
    for (const row of rows) await ctx.db.patch(row._id, { status: "skipped", skipReason: "cancelled", fallbackDueAt: undefined, updatedAt: now });
    if (rows.length > 0) await bumpCampaign(ctx, campaign, { skipped: rows.length });
    if (rows.length === MATERIALIZE_STEP) await ctx.scheduler.runAfter(0, internal.campaigns.internal.cancelPending, { campaignId });
    return null;
  },
});

