import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { findSendChannel } from "../channels/lib";
import { bumpEntityStat, readEntityStats } from "../core/events";
import { canSendLive } from "../core/hooks";
import { readUsage, reserveSmsCredits, settleReservation } from "../core/usage";
import { fail } from "../lib/errors";
import { RATE_CURRENCY, smsCredits, whatsappCostMinor } from "../lib/rates";
import { smsSegments } from "../lib/sms";
import { isWithinSendWindow, MINUTE } from "../lib/time";
import { checkSendability, readMessagingSettings, type EnqueueArgs, type MessagingSettings } from "../messaging/lib";
import { isDemoProvider } from "../messaging/providers";
import type { CampaignGoal, ChannelType, FailureReason, Purpose } from "../schema/_shared";
import { makeEvaluator } from "../segments/lib";

// Spec §7.5 campaign rules shared by queries, mutations and the fan-out chain (internal.ts).

type Ctx = QueryCtx | MutationCtx;
export type Campaign = Doc<"campaigns">;

export const ESTIMATE_SCAN = 1_000;
export const MAX_DRAFT_CONTACTS = 1_000;
export const DEFAULT_FALLBACK_MINUTES = 60;

export const GOAL_LABELS: Record<CampaignGoal, string> = {
  promo: "Promo", winback: "Winback", appointment_reminder: "Appointment reminder", enquiry_follow_up: "Enquiry follow-up",
  review_request: "Review request", referral_request: "Referral request", event_invite: "Event invite", announcement: "New product or service announcement",
};

/** §7.5 step 1: appointment reminders and enquiry follow-ups are service messages; everything else is marketing. */
export function goalPurpose(goal: CampaignGoal): Purpose {
  return goal === "appointment_reminder" || goal === "enquiry_follow_up" ? "service" : "marketing";
}

export const STRATEGY_CHANNELS: Record<Campaign["channelStrategy"], ChannelType[]> = {
  whatsapp_only: ["whatsapp"], sms_only: ["sms"], whatsapp_then_sms: ["whatsapp", "sms"], sms_then_whatsapp: ["sms", "whatsapp"],
};
export const hasFallback = (campaign: Pick<Campaign, "channelStrategy">) => STRATEGY_CHANNELS[campaign.channelStrategy].length > 1;

/** Messages per second by channel (spec §7.5 dispatch); env overrides for live channels. */
export function sendRate(channelType: ChannelType, demo: boolean): number {
  if (demo) return 50;
  const override = Number(process.env[channelType === "whatsapp" ? "SEND_RATE_WHATSAPP" : "SEND_RATE_SMS"]);
  if (Number.isFinite(override) && override > 0) return override;
  return channelType === "whatsapp" ? 20 : 10;
}

/** Everything per-business a batch needs, loaded once (keeps index reads per transaction low). */
export type PlanContext = {
  business: Doc<"businesses">; campaign: Campaign; settings: MessagingSettings; template: Doc<"templates"> | null;
  channels: Record<ChannelType, Doc<"channels"> | null>; purpose: Purpose;
};

export async function loadPlanContext(ctx: Ctx, campaign: Campaign): Promise<PlanContext> {
  const business = await ctx.db.get(campaign.businessId);
  if (!business) fail("NOT_FOUND", "This workspace no longer exists.");
  const template = campaign.message.templateId ? await ctx.db.get(campaign.message.templateId) : null;
  return {
    business, campaign, template, purpose: goalPurpose(campaign.goal),
    settings: await readMessagingSettings(ctx, business._id),
    channels: { whatsapp: await findSendChannel(ctx, business._id, "whatsapp"), sms: await findSendChannel(ctx, business._id, "sms") },
  };
}

function usesTemplate(template: Doc<"templates"> | null, channel: ChannelType) {
  return !!template && (template.channel === channel || template.channel === "both");
}

/** The body the campaign sends on `channel` (without variables rendered), for estimates. */
export function bodyFor(plan: Pick<PlanContext, "campaign" | "template">, channel: ChannelType): string {
  const { campaign, template } = plan;
  if (usesTemplate(template, channel)) return channel === "sms" ? template!.smsBody ?? template!.body : template!.body;
  const base = channel === "sms" ? campaign.message.smsBody ?? campaign.message.body : campaign.message.body;
  return campaign.message.cta ? `${base}\n\n${campaign.message.cta.label}: ${campaign.message.cta.url}` : base;
}

/**
 * Channel for one recipient: the strategy's channels in order, first sendable wins. When the
 * first channel is blocked (no WhatsApp, channel-specific opt-out…), the second is used directly.
 */
export async function planRecipient(ctx: Ctx, plan: PlanContext, contact: Doc<"contacts">): Promise<{ ok: true; channel: ChannelType; deferUntil?: number } | { ok: false; reason: FailureReason }> {
  let firstFailure: FailureReason | undefined;
  const conversation = await ctx.db.query("conversations")
    .withIndex("by_business_contact", q => q.eq("businessId", contact.businessId).eq("contactId", contact._id)).first();
  for (const channel of STRATEGY_CHANNELS[plan.campaign.channelStrategy]) {
    const templated = usesTemplate(plan.template, channel);
    const result = await checkSendability(ctx, {
      business: plan.business, contact, channelType: channel, purpose: plan.purpose, conversation,
      hasTemplate: templated, hasApprovedTemplate: templated && plan.template?.status === "approved",
      smsBody: bodyFor(plan, channel), fromReservation: plan.campaign.creditsReserved > 0,
      settings: plan.settings, channels: plan.channels,
    });
    if (result.ok) return { ok: true, channel, deferUntil: result.deferUntil };
    firstFailure ??= result.reason;
  }
  return { ok: false, reason: firstFailure! };
}

/** enqueueMessage arguments for one recipient on `channel`. */
export async function sendArgsFor(ctx: Ctx, plan: PlanContext, contactId: Id<"contacts">, channel: ChannelType): Promise<EnqueueArgs> {
  const { campaign, template } = plan;
  const templated = usesTemplate(template, channel);
  let media: EnqueueArgs["media"];
  if (channel === "whatsapp" && campaign.message.mediaStorageId) {
    const file = await ctx.db.system.get(campaign.message.mediaStorageId);
    if (file) media = { storageId: campaign.message.mediaStorageId, mimeType: file.contentType ?? "application/octet-stream" };
  }
  return {
    businessId: campaign.businessId, contactId, channel, purpose: plan.purpose,
    templateId: templated ? template!._id : undefined, body: templated ? undefined : bodyFor(plan, channel),
    variableDefaults: campaign.message.variableDefaults, media,
    source: { type: "campaign", campaignId: campaign._id, userId: campaign.createdBy },
  };
}

/** Up to ESTIMATE_SCAN audience contacts plus the (estimated) audience size. Never paginates. */
export async function sampleAudience(ctx: Ctx, campaign: Campaign): Promise<{ contacts: Doc<"contacts">[]; total: number; exact: boolean }> {
  const live = (contact: Doc<"contacts"> | null): contact is Doc<"contacts"> => !!contact && contact.deletedAt === undefined && contact.businessId === campaign.businessId;
  if (campaign.audience.type === "contacts") {
    const rows = await ctx.db.query("campaignRecipients").withIndex("by_campaign_contact", q => q.eq("campaignId", campaign._id)).take(ESTIMATE_SCAN + 1);
    const contacts = (await Promise.all(rows.slice(0, ESTIMATE_SCAN).map(row => ctx.db.get(row.contactId)))).filter(live);
    const exact = rows.length <= ESTIMATE_SCAN;
    return { contacts, total: exact ? contacts.length : Math.max(campaign.audience.contactCount ?? 0, contacts.length), exact };
  }
  const segment = campaign.audience.segmentId ? await ctx.db.get(campaign.audience.segmentId) : null;
  if (!segment || segment.businessId !== campaign.businessId) return { contacts: [], total: 0, exact: true };
  if (segment.type === "static") {
    const rows = await ctx.db.query("segmentMembers").withIndex("by_segment", q => q.eq("segmentId", segment._id)).take(ESTIMATE_SCAN + 1);
    const contacts = (await Promise.all(rows.slice(0, ESTIMATE_SCAN).map(row => ctx.db.get(row.contactId)))).filter(live);
    const exact = rows.length <= ESTIMATE_SCAN;
    return { contacts, total: exact ? contacts.length : Math.max(segment.contactCount, contacts.length), exact };
  }
  const evaluate = await makeEvaluator(ctx, campaign.businessId, segment.rules);
  const scanned = await ctx.db.query("contacts").withIndex("by_business_created", q => q.eq("businessId", campaign.businessId)).order("desc").take(ESTIMATE_SCAN);
  const contacts: Doc<"contacts">[] = [];
  for (const contact of scanned) if (live(contact) && await evaluate(contact)) contacts.push(contact);
  const exact = scanned.length < ESTIMATE_SCAN;
  if (exact) return { contacts, total: contacts.length, exact };
  // A fresh recount is exact; otherwise extrapolate the sampled match rate to all contacts.
  if (segment.countStatus === "fresh") return { contacts, total: Math.max(segment.contactCount, contacts.length), exact };
  const allContacts = (await readUsage(ctx, campaign.businessId, { period: false })).contactCount;
  return { contacts, total: Math.round((contacts.length / scanned.length) * Math.max(allContacts, scanned.length)), exact };
}

export type Estimate = NonNullable<Campaign["estimate"]> & { exact: boolean };

const EXCLUSION: Partial<Record<FailureReason, keyof Estimate["excluded"]>> = {
  no_consent: "noConsent", opted_out: "optedOut", invalid_number: "invalid", contact_deleted: "invalid",
};

/** §7.5 estimate: reachable per channel, exclusions by reason, WhatsApp cost and SMS credits (scaled when sampled). */
export async function computeEstimate(ctx: Ctx, campaign: Campaign): Promise<Estimate> {
  const plan = await loadPlanContext(ctx, campaign);
  const { contacts, total, exact } = await sampleAudience(ctx, campaign);
  const counts = { whatsapp: 0, sms: 0, noConsent: 0, optedOut: 0, invalid: 0, noChannel: 0, credits: 0, waCost: 0 };
  const waCategory = plan.template?.waCategory ?? (plan.purpose === "marketing" ? "marketing" : "utility");
  for (const contact of contacts) {
    const result = await planRecipient(ctx, plan, contact);
    if (!result.ok) {
      counts[EXCLUSION[result.reason] ?? "noChannel"]++;
      continue;
    }
    counts[result.channel]++;
    const demo = isDemoProvider(plan.channels[result.channel]?.provider);
    if (demo) continue;
    if (result.channel === "sms") counts.credits += smsCredits(smsSegments(bodyFor(plan, "sms")).segments, contact.phoneCountry, plan.business.country);
    else counts.waCost += whatsappCostMinor(contact.phoneCountry, waCategory, 1);
  }
  const scale = contacts.length > 0 ? total / contacts.length : 0;
  const scaled = (value: number) => Math.round(value * scale);
  return {
    audience: total, whatsappReachable: scaled(counts.whatsapp), smsReachable: scaled(counts.sms),
    excluded: { noConsent: scaled(counts.noConsent), optedOut: scaled(counts.optedOut), invalid: scaled(counts.invalid), noChannel: scaled(counts.noChannel) },
    whatsappCostMinor: Math.ceil(counts.waCost * scale), smsCredits: Math.ceil(counts.credits * scale), currency: RATE_CURRENCY,
    computedAt: Date.now(), exact,
  };
}

const OPT_OUT_LANGUAGE = /\b(stop|unsubscribe|opt[ -]?out)\b/i;

/**
 * Launch validation (§7.5): complete draft, channels connected, approved WhatsApp template, test
 * sent since the last message edit, confirmations, SMS opt-out language, plan gate for live
 * channels, audience after exclusions. Returns the fresh estimate.
 */
export async function validateForLaunch(ctx: MutationCtx, campaign: Campaign): Promise<{ plan: PlanContext; estimate: Estimate }> {
  const plan = await loadPlanContext(ctx, campaign);
  const channels = STRATEGY_CHANNELS[campaign.channelStrategy];
  if (!campaign.name.trim()) fail("VALIDATION", "Give the campaign a name.", { field: "name" });
  if (campaign.audience.type !== "contacts" && !campaign.audience.segmentId) fail("VALIDATION", "Choose who should receive this campaign.", { field: "audience" });
  if (campaign.audience.segmentId) {
    const segment = await ctx.db.get(campaign.audience.segmentId);
    if (!segment || segment.businessId !== campaign.businessId || segment.archivedAt !== undefined) fail("VALIDATION", "The chosen segment is no longer available.", { field: "audience" });
  }
  if (plan.template && (plan.template.businessId !== campaign.businessId || plan.template.status === "archived")) fail("VALIDATION", "The chosen template is no longer available.", { field: "message" });
  for (const channel of channels) {
    if (!plan.channels[channel]) fail("CHANNEL_NOT_READY", `Connect ${channel === "sms" ? "SMS" : "WhatsApp"} before launching this campaign.`, { channel });
    if (!usesTemplate(plan.template, channel) && !bodyFor(plan, channel).trim()) fail("VALIDATION", "Write the message before launching.", { field: "message" });
  }
  if (channels.includes("whatsapp") && plan.template?.status !== "approved") {
    fail("VALIDATION", "WhatsApp campaigns need an approved template. Submit the message as a template and wait for approval.", { field: "message" });
  }
  if (!campaign.test) fail("VALIDATION", "Send yourself a test message before launching.", { field: "test" });
  if (plan.purpose === "marketing" && !campaign.confirmations.consent) fail("VALIDATION", "Confirm that these contacts agreed to receive this message.", { field: "confirmations" });
  if (channels.includes("sms")) {
    if (!campaign.confirmations.smsOptOut) fail("VALIDATION", "Confirm the SMS includes opt-out language.", { field: "confirmations" });
    if (plan.purpose === "marketing" && !OPT_OUT_LANGUAGE.test(bodyFor(plan, "sms"))) {
      fail("VALIDATION", `Add opt-out language to the SMS, for example "${plan.settings.messaging.defaultOptOutText}".`, { field: "message" });
    }
  }
  const live = channels.some(channel => !isDemoProvider(plan.channels[channel]?.provider));
  if (live && !(await canSendLive(ctx, plan.business))) {
    fail("PLAN_LIMIT", "Sending to real customers needs an active plan. Upgrade to launch this campaign.", { feature: "live_channels", recommendedPlan: "growth" });
  }
  const estimate = await computeEstimate(ctx, campaign);
  if (estimate.whatsappReachable + estimate.smsReachable === 0) fail("VALIDATION", "No one in this audience can receive the campaign after exclusions.", { field: "audience" });
  return { plan, estimate };
}

/** Schedule must be in the future and, with quiet hours on, inside the send window. */
export function validateSchedule(scheduledAt: number, plan: PlanContext, now = Date.now()) {
  if (scheduledAt < now + MINUTE) fail("VALIDATION", "Choose a time at least a minute from now.", { field: "scheduledAt" });
  const { messaging } = plan.settings;
  if (messaging.quietHoursEnabled && !isWithinSendWindow(scheduledAt, { start: messaging.sendWindowStart, end: messaging.sendWindowEnd }, plan.business.timezone)) {
    fail("VALIDATION", `Choose a time inside your send window (${messaging.sendWindowStart}–${messaging.sendWindowEnd}).`, { field: "scheduledAt" });
  }
}

/** Reserves SMS credits for live SMS sends (demo channels never use credits). Returns the amount reserved. */
export async function reserveForLaunch(ctx: MutationCtx, plan: PlanContext, estimate: Estimate): Promise<number> {
  const live = plan.channels.sms && !isDemoProvider(plan.channels.sms.provider);
  if (!live || estimate.smsCredits <= 0) return 0;
  await reserveSmsCredits(ctx, { businessId: plan.business._id, amount: estimate.smsCredits, campaignId: plan.campaign._id, createdBy: plan.campaign.createdBy });
  return estimate.smsCredits;
}

/** Settles the campaign's reservation when it ends: charges what was used, releases the rest. */
export async function releaseCampaignCredits(ctx: MutationCtx, campaign: Campaign): Promise<number> {
  if (campaign.creditsReserved <= 0) return 0;
  const used = (await readEntityStats(ctx, "campaign", campaign._id)).credits_used ?? 0;
  return settleReservation(ctx, { businessId: campaign.businessId, campaignId: campaign._id, reserved: campaign.creditsReserved, used });
}

export async function bumpCampaign(ctx: MutationCtx, campaign: Pick<Campaign, "_id" | "businessId">, counts: Record<string, number>) {
  await bumpEntityStat(ctx, { businessId: campaign.businessId, entityType: "campaign", entityId: campaign._id, counts });
}

/** Campaign funnel from sharded entity stats (exact counts, O(shards) reads). */
export async function campaignStats(ctx: Ctx, campaignId: Id<"campaigns">) {
  const stats = await readEntityStats(ctx, "campaign", campaignId);
  const get = (key: string) => stats[key] ?? 0;
  return {
    queued: get("queued"), skipped: get("skipped"), sent: get("sent"), delivered: get("delivered"), read: get("read"),
    failed: get("failed"), replies: get("replies"), conversions: get("conversions"), optOuts: get("opt_outs"), creditsUsed: get("credits_used"),
  };
}

const SAMPLE_CAMPAIGNS: Array<{ name: string; goal: CampaignGoal; strategy: Campaign["channelStrategy"]; body: string; daysAgo: number; stats: Record<string, number> }> = [
  {
    name: "Rainy Day Promo", goal: "promo", strategy: "sms_only", daysAgo: 9,
    body: "Rainy day in {{city}}? Show this SMS at {{business_name}} today for 20% off. Reply STOP to opt out.",
    stats: { queued: 840, skipped: 26, sent: 840, delivered: 832, failed: 8, replies: 96, conversions: 21, opt_outs: 4 },
  },
  {
    name: "Win back inactive customers", goal: "winback", strategy: "whatsapp_then_sms", daysAgo: 4,
    body: "Hi {{first_name}}, we miss you at {{business_name}}! Book this week for 15% off.",
    stats: { queued: 310, skipped: 12, sent: 310, delivered: 301, read: 188, failed: 9, fallbacks: 14, replies: 54, conversions: 17, opt_outs: 2 },
  },
];

/**
 * Demo seed (§7.5): two completed sample campaigns with realistic funnel stats (entity stats only;
 * B's demo seed owns statsDaily history). Marked `createdBy: "system"`; idempotent by name.
 */
export async function seedDemo(ctx: MutationCtx, businessId: Id<"businesses">, created?: Id<"campaigns">[]): Promise<Id<"campaigns">[]> {
  const existing = await ctx.db.query("campaigns").withIndex("by_business_created", q => q.eq("businessId", businessId)).take(500);
  const ids: Id<"campaigns">[] = [];
  const now = Date.now();
  for (const sample of SAMPLE_CAMPAIGNS) {
    const found = existing.find(row => row.name === sample.name && row.createdBy === "system");
    if (found) {
      ids.push(found._id);
      continue;
    }
    const launchedAt = now - sample.daysAgo * 24 * 60 * MINUTE;
    const id = await ctx.db.insert("campaigns", {
      businessId, name: sample.name, description: "Sample campaign", goal: sample.goal, status: "completed", builderStep: 6,
      audience: { type: "segment", contactCount: sample.stats.queued + sample.stats.skipped }, channelStrategy: sample.strategy,
      fallbackAfterMinutes: DEFAULT_FALLBACK_MINUTES, message: { body: sample.body, variableDefaults: { first_name: "there" } },
      confirmations: { consent: true, smsOptOut: true }, creditsReserved: 0, createdBy: "system",
      launchedAt, completedAt: launchedAt + 2 * 60 * MINUTE, createdAt: launchedAt - 60 * MINUTE, updatedAt: launchedAt + 2 * 60 * MINUTE,
    });
    await bumpEntityStat(ctx, { businessId, entityType: "campaign", entityId: id, counts: sample.stats });
    ids.push(id);
    created?.push(id);
  }
  return ids;
}
