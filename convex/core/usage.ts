import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { fail } from "../lib/errors";
import { dayKey, monthKey } from "../lib/time";
import { bumpStat, readStats } from "./events";

// Spec §5.5. One businessUsage row per business.
//
// Hot-document rule (K9, A4.4): live sends never write this row. Period usage goes to sharded
// `statsDaily` rollups (`live_whatsapp_messages`, `live_sms_segments`), which readUsage adds to
// the row's own counters (those now only hold usage recorded before A4.4 in the current period).
// Campaign SMS sends consume their reservation without touching the row; settleReservation
// charges what was used when the campaign ends.
//
// SMS credits: `smsCreditBalance` is every credit the business owns; `smsCreditsReserved` is
// the part held for running campaigns, so available = balance − reserved. Ledger deltas
// track *available* credits: purchase/grant/refund/adjustment (±), send (−) for a direct
// send, reserve (−) and release (+). A send paid from a reservation consumes the
// reservation without a ledger row (the reserve row already counted it), so the sum of
// ledger deltas always equals available credits.

export type UsageView = Omit<Doc<"businessUsage">, "_id" | "_creationTime"> & { _id?: Id<"businessUsage"> };

async function businessPeriod(ctx: QueryCtx | MutationCtx, businessId: Id<"businesses">, now: number) {
  const business = await ctx.db.get(businessId);
  if (!business) fail("NOT_FOUND", "This workspace no longer exists.");
  return monthKey(now, business.timezone);
}

function defaults(businessId: Id<"businesses">, period: string, now: number): UsageView {
  return {
    businessId, contactCount: 0, smsCreditBalance: 0, smsCreditsReserved: 0,
    period, periodSmsSegments: 0, periodWhatsappMessages: 0, warnings: {}, updatedAt: now,
  };
}

async function findUsage(ctx: QueryCtx | MutationCtx, businessId: Id<"businesses">) {
  return ctx.db.query("businessUsage").withIndex("by_business", q => q.eq("businessId", businessId)).first();
}

/** Mutation: the usage row, created on first use and rolled over to the current "YYYY-MM" period. */
export async function getUsage(ctx: MutationCtx, businessId: Id<"businesses">): Promise<Doc<"businessUsage">> {
  const now = Date.now();
  const period = await businessPeriod(ctx, businessId, now);
  const row = await findUsage(ctx, businessId);
  if (!row) {
    const id = await ctx.db.insert("businessUsage", defaults(businessId, period, now));
    return (await ctx.db.get(id))!;
  }
  if (row.period !== period) {
    await ctx.db.patch(row._id, { period, periodSmsSegments: 0, periodWhatsappMessages: 0, updatedAt: now });
    return (await ctx.db.get(row._id))!;
  }
  return row;
}

export const LIVE_WHATSAPP_METRIC = "live_whatsapp_messages";
export const LIVE_SMS_METRIC = "live_sms_segments";

/**
 * Query-safe read: the stored row, or zeroed defaults when it does not exist yet (period counters
 * reset if stale). With `period` (default) the counters include this month's sharded rollups;
 * engine paths that only need credits or the contact count pass `{ period: false }` so they never
 * read rows that concurrent sends write.
 */
export async function readUsage(ctx: QueryCtx | MutationCtx, businessId: Id<"businesses">, options: { period?: boolean } = {}): Promise<UsageView> {
  const now = Date.now();
  const business = await ctx.db.get(businessId);
  if (!business) fail("NOT_FOUND", "This workspace no longer exists.");
  const period = monthKey(now, business.timezone);
  const row = await findUsage(ctx, businessId);
  const base: UsageView = !row ? defaults(businessId, period, now)
    : row.period === period ? row : { ...row, period, periodSmsSegments: 0, periodWhatsappMessages: 0 };
  if (options.period === false) return base;
  const range = { businessId, dim: "all", fromDay: `${period}-01`, toDay: dayKey(now, business.timezone) };
  const [whatsapp, sms] = await Promise.all([
    readStats(ctx, { ...range, metric: LIVE_WHATSAPP_METRIC }), readStats(ctx, { ...range, metric: LIVE_SMS_METRIC }),
  ]);
  return {
    ...base,
    periodWhatsappMessages: base.periodWhatsappMessages + whatsapp.reduce((total, day) => total + day.count, 0),
    periodSmsSegments: base.periodSmsSegments + sms.reduce((total, day) => total + day.sum, 0),
  };
}

export async function adjustContactCount(ctx: MutationCtx, businessId: Id<"businesses">, delta: number): Promise<void> {
  if (delta === 0) return;
  const usage = await getUsage(ctx, businessId);
  await ctx.db.patch(usage._id, { contactCount: Math.max(0, usage.contactCount + delta), updatedAt: Date.now() });
}

/** Counts live messages against the current period (sharded; demo-channel messages are not counted by callers). */
export async function addPeriodUsage(ctx: MutationCtx, businessId: Id<"businesses">, usage: { smsSegments?: number; whatsappMessages?: number }) {
  if (usage.whatsappMessages) await bumpStat(ctx, { businessId, metric: LIVE_WHATSAPP_METRIC, dims: [], count: usage.whatsappMessages });
  if (usage.smsSegments) await bumpStat(ctx, { businessId, metric: LIVE_SMS_METRIC, dims: [], count: 1, sum: usage.smsSegments });
}

export function availableCredits(usage: Pick<UsageView, "smsCreditBalance" | "smsCreditsReserved">): number {
  return usage.smsCreditBalance - usage.smsCreditsReserved;
}

function requirePositive(amount: number) {
  if (!Number.isInteger(amount) || amount <= 0) fail("VALIDATION", "Credit amounts must be whole numbers above zero.", { field: "amount" });
}

/** Adds credits (purchase, grant, refund or a positive adjustment). */
export async function grantSmsCredits(ctx: MutationCtx, args: {
  businessId: Id<"businesses">; amount: number; reason?: "purchase" | "grant" | "refund" | "adjustment";
  paymentRef?: string; createdBy?: string;
}): Promise<void> {
  requirePositive(args.amount);
  const usage = await getUsage(ctx, args.businessId);
  const now = Date.now();
  await ctx.db.patch(usage._id, { smsCreditBalance: usage.smsCreditBalance + args.amount, updatedAt: now });
  await ctx.db.insert("smsCreditLedger", {
    businessId: args.businessId, delta: args.amount, reason: args.reason ?? "grant",
    paymentRef: args.paymentRef, createdBy: args.createdBy, createdAt: now,
  });
}

/**
 * Spends available credits for one message (single sends, automations, API, and campaign sends
 * after the campaign ended). Throws INSUFFICIENT_CREDITS, except with `allowOverdraft` (the
 * provider already accepted the message, so the charge is recorded even below zero).
 * Campaign sends while the campaign runs don't call this: see settleReservation.
 */
export async function debitSmsCredits(ctx: MutationCtx, args: {
  businessId: Id<"businesses">; amount: number; messageId?: Id<"messages">; campaignId?: Id<"campaigns">;
  allowOverdraft?: boolean; createdBy?: string;
}): Promise<void> {
  requirePositive(args.amount);
  const usage = await getUsage(ctx, args.businessId);
  const now = Date.now();
  if (!args.allowOverdraft && availableCredits(usage) < args.amount) fail("INSUFFICIENT_CREDITS", "You don't have enough SMS credits. Add credits to keep sending.");
  await ctx.db.patch(usage._id, { smsCreditBalance: usage.smsCreditBalance - args.amount, updatedAt: now });
  await ctx.db.insert("smsCreditLedger", {
    businessId: args.businessId, delta: -args.amount, reason: "send",
    messageId: args.messageId, campaignId: args.campaignId, createdBy: args.createdBy, createdAt: now,
  });
}

/**
 * Ends a campaign's reservation in one write: charges `used` credits and returns the rest.
 * Ledger: a `release` row for what was not used, or a `send` row for any use beyond the
 * reservation (the `reserve` row already counted the reserved part). Returns the amount released.
 */
export async function settleReservation(ctx: MutationCtx, args: {
  businessId: Id<"businesses">; campaignId: Id<"campaigns">; reserved: number; used: number;
}): Promise<number> {
  if (args.reserved <= 0) return 0;
  const usage = await getUsage(ctx, args.businessId);
  const now = Date.now();
  const used = Math.max(0, Math.round(args.used));
  await ctx.db.patch(usage._id, {
    smsCreditBalance: usage.smsCreditBalance - used, smsCreditsReserved: Math.max(0, usage.smsCreditsReserved - args.reserved), updatedAt: now,
  });
  const released = Math.max(0, args.reserved - used);
  if (released > 0) await ctx.db.insert("smsCreditLedger", { businessId: args.businessId, delta: released, reason: "release", campaignId: args.campaignId, createdAt: now });
  if (used > args.reserved) await ctx.db.insert("smsCreditLedger", { businessId: args.businessId, delta: args.reserved - used, reason: "send", campaignId: args.campaignId, createdAt: now });
  return released;
}

/** Holds available credits for a campaign. Throws INSUFFICIENT_CREDITS. */
export async function reserveSmsCredits(ctx: MutationCtx, args: {
  businessId: Id<"businesses">; amount: number; campaignId?: Id<"campaigns">; createdBy?: string;
}): Promise<void> {
  requirePositive(args.amount);
  const usage = await getUsage(ctx, args.businessId);
  if (availableCredits(usage) < args.amount) fail("INSUFFICIENT_CREDITS", "You don't have enough SMS credits for this campaign. Add credits or reduce the audience.");
  const now = Date.now();
  await ctx.db.patch(usage._id, { smsCreditsReserved: usage.smsCreditsReserved + args.amount, updatedAt: now });
  await ctx.db.insert("smsCreditLedger", {
    businessId: args.businessId, delta: -args.amount, reason: "reserve", campaignId: args.campaignId, createdBy: args.createdBy, createdAt: now,
  });
}

/** Returns unused reserved credits (capped at what is reserved). Returns the amount released. */
export async function releaseSmsCredits(ctx: MutationCtx, args: {
  businessId: Id<"businesses">; amount: number; campaignId?: Id<"campaigns">; createdBy?: string;
}): Promise<number> {
  requirePositive(args.amount);
  const usage = await getUsage(ctx, args.businessId);
  const released = Math.min(args.amount, usage.smsCreditsReserved);
  if (released === 0) return 0;
  const now = Date.now();
  await ctx.db.patch(usage._id, { smsCreditsReserved: usage.smsCreditsReserved - released, updatedAt: now });
  await ctx.db.insert("smsCreditLedger", {
    businessId: args.businessId, delta: released, reason: "release", campaignId: args.campaignId, createdBy: args.createdBy, createdAt: now,
  });
  return released;
}
