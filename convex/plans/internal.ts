import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { notify } from "../notifications/lib";
import { usageMeterLabels } from "../lib/plans";
import { getUsageState } from "./usage";

async function checkUsage(ctx: MutationCtx, business: Doc<"businesses">) {
  const { usage, used, levels, available, entitlements } = await getUsageState(ctx, business);
  if (!usage._id) return;
  const warnings = { ...usage.warnings };
  for (const key of ["contacts", "seats", "activeAutomations", "smsCredits"] as const) {
    const level = levels[key];
    const previous = warnings[key] ?? 0;
    const sms = key === "smsCredits";
    if (level > previous) await notify(ctx, {
      businessId: business._id, to: { permission: "billing.view" },
      type: sms ? "low_sms_credits" : "usage_limit",
      title: sms ? "SMS credits are low" : level === 100 ? "Limit reached for " + usageMeterLabels[key].toLowerCase() : "Approaching your limit for " + usageMeterLabels[key].toLowerCase(),
      body: sms ? `Your workspace has ${available} SMS credits available.` :
        `Your workspace is using ${used[key]} of ${entitlements.limits[key]} ${usageMeterLabels[key].toLowerCase()}.`,
      href: sms ? "/dashboard/billing?credits=1" : "/dashboard/billing",
      severity: level === 100 ? "critical" : level === 90 ? "warning" : "info",
    });
    if (level) warnings[key] = level;
    else delete warnings[key];
  }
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
