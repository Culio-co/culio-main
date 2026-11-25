import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { readStats } from "../core/events";
import { LIVE_SMS_METRIC, readUsage } from "../core/usage";
import { addDays, dayKey } from "../lib/time";
import { notify } from "../notifications/lib";
import { listActiveMembers } from "../workspace/lib";
import { getEntitlements } from "./lib";

const labels = { contacts: "contacts", seats: "team seats", activeAutomations: "active automations" } as const;

function threshold(count: number, max: number | null) {
  if (!max || count < max * 0.7) return 0;
  if (count >= max) return 100;
  return count >= max * 0.9 ? 90 : 70;
}

async function checkUsage(ctx: MutationCtx, business: Doc<"businesses">) {
  const businessId = business._id;
  const usage = await readUsage(ctx, businessId, { period: false });
  if (!usage._id) return;
  const today = dayKey(Date.now(), business.timezone);
  const [{ limits }, members, automations, sms, smsChannels] = await Promise.all([
    getEntitlements(ctx, business), listActiveMembers(ctx, businessId),
    ctx.db.query("automations").withIndex("by_business_status", q =>
      q.eq("businessId", businessId).eq("status", "active")).collect(),
    readStats(ctx, { businessId, metric: LIVE_SMS_METRIC, dim: "all", fromDay: addDays(today, -29), toDay: today }),
    ctx.db.query("channels").withIndex("by_business_type", q => q.eq("businessId", businessId).eq("type", "sms")).collect(),
  ]);
  const used = { contacts: usage.contactCount, seats: members.length, activeAutomations: automations.length };
  const warnings = { ...usage.warnings };
  const report = async (key: string, level: number, title: string, body: string, smsCredits = false) => {
    const previous = warnings[key] ?? 0;
    if (level > previous) await notify(ctx, {
      businessId, to: { permission: "billing.view" },
      type: smsCredits ? "low_sms_credits" : "usage_limit", title, body,
      href: smsCredits ? "/dashboard/billing?credits=1" : "/dashboard/billing",
      severity: level === 100 ? "critical" : level === 90 ? "warning" : "info",
    });
    if (level) warnings[key] = level;
    else delete warnings[key];
  };

  for (const key of Object.keys(labels) as (keyof typeof labels)[]) {
    const max = limits[key];
    const level = threshold(used[key], max);
    await report(key, level, level === 100 ? `Limit reached for ${labels[key]}` : `Approaching your limit for ${labels[key]}`,
      `Your workspace is using ${used[key]} of ${max} ${labels[key]}.`);
  }
  const recentSms = sms.reduce((sum, row) => sum + row.sum, 0);
  const balance = Math.max(0, usage.smsCreditBalance - usage.smsCreditsReserved);
  const usesSms = recentSms > 0 || usage.smsCreditBalance > 0 || smsChannels.some(row => row.status === "connected" && row.provider !== "demo");
  const low = usesSms && balance < Math.max(50, recentSms * 0.2);
  await report("smsCredits", low ? (balance === 0 ? 100 : 90) : 0, "SMS credits are low",
    `Your workspace has ${balance} SMS credits available.`, true);

  if (JSON.stringify(warnings) !== JSON.stringify(usage.warnings)) await ctx.db.patch(usage._id, { warnings });
}

export const usageSweep = internalMutation({
  args: { cursor: v.union(v.null(), v.string()) },
  returns: v.null(),
  handler: async (ctx, { cursor }) => {
    const workspaces = await ctx.db.query("businesses").paginate({ cursor, numItems: 15 });
    for (const business of workspaces.page) await checkUsage(ctx, business);
    if (!workspaces.isDone)
      await ctx.scheduler.runAfter(0, internal.plans.internal.usageSweep, { cursor: workspaces.continueCursor });
    return null;
  },
});
