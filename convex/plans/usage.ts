import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { readStats } from "../core/events";
import { availableCredits, readUsage } from "../core/usage";
import { addDays, dayKey } from "../lib/time";
import { listActiveMembers } from "../workspace/lib";
import { getEntitlements } from "./lib";

import { usageMeterLabels } from "../lib/plans";

type Meter = keyof typeof usageMeterLabels;
type MeterCounts = Record<Meter, number>;
type MeterLimits = Record<Meter, number | null>;
export type WarningLevel = 0 | 70 | 90 | 100;

function threshold(count: number, max: number | null): WarningLevel {
  if (max === null || count / max < 0.7) return 0;
  if (count >= max) return 100;
  return count / max >= 0.9 ? 90 : 70;
}

export function warningLevels(used: MeterCounts, limits: MeterLimits, available: number, recentCredits: number, usesSms: boolean) {
  const balance = Math.max(0, available);
  const low = usesSms && balance < Math.max(50, recentCredits * 0.2);
  const consumption = usesSms && recentCredits > 0 ? threshold(recentCredits, recentCredits + balance) : 0;
  return {
    contacts: threshold(used.contacts, limits.contacts),
    seats: threshold(used.seats, limits.seats),
    activeAutomations: threshold(used.activeAutomations, limits.activeAutomations),
    smsCredits: (low ? (balance === 0 ? 100 : 90) : consumption) as WarningLevel,
  };
}

export async function getUsageState(ctx: QueryCtx, business: Doc<"businesses">, withPeriod = false) {
  const businessId = business._id;
  const today = dayKey(Date.now(), business.timezone);
  const [entitlements, usage, members, active, sms, channels] = await Promise.all([
    getEntitlements(ctx, business), readUsage(ctx, businessId, { period: withPeriod }), listActiveMembers(ctx, businessId),
    ctx.db.query("automations").withIndex("by_business_status", q => q.eq("businessId", businessId).eq("status", "active")).collect(),
    readStats(ctx, { businessId, metric: "sms_credits_used", dim: "all", fromDay: addDays(today, -29), toDay: today }),
    ctx.db.query("channels").withIndex("by_business_type", q => q.eq("businessId", businessId).eq("type", "sms")).collect(),
  ]);
  const used = { contacts: usage.contactCount, seats: members.length, activeAutomations: active.length };
  const available = availableCredits(usage);
  const recentCredits = sms.reduce((sum, row) => sum + row.sum, 0);
  const usesSms = recentCredits > 0 || usage.smsCreditBalance > 0 ||
    channels.some(row => row.status === "connected" && row.provider !== "demo");
  const levels = warningLevels(used, entitlements.limits, available, recentCredits, usesSms);
  return { entitlements, usage, used, levels, available, today };
}

export function periodStat(ctx: QueryCtx, businessId: Id<"businesses">, today: string, metric: string) {
  return readStats(ctx, { businessId, metric, dim: "all", fromDay: today.slice(0, 7) + "-01", toDay: today });
}
