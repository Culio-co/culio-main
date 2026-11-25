import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation } from "../_generated/server";
import { dayKey, zonedParts } from "../lib/time";
import { SCANNED_TRIGGERS } from "./graph";
import { runStep, scheduledTriggerMatches, startRun } from "./lib";

// Spec §7.6 scheduled work: the run executor and the hourly scan for inactivity / date triggers.

export const SCAN_LOCAL_HOUR = 8;
export const SCAN_PAGE = 500;

export const step = internalMutation({
  args: { runId: v.id("automationRuns"), wakeToken: v.number(), resume: v.optional(v.object({ branch: v.string() })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    await runStep(ctx, args);
    return null;
  },
});

/**
 * Hourly (convex/messaging/scheduled.ts registers it): for each active inactivity / date-field
 * automation whose business is at its local scan hour (08:00), starts a paged scan of contacts.
 * Does nothing when no business has such an automation.
 */
export const dailyScan = internalMutation({
  args: {},
  returns: v.number(),
  handler: async ctx => {
    const now = Date.now();
    let scheduled = 0;
    for (const triggerType of SCANNED_TRIGGERS) {
      const automations = await ctx.db.query("automations").withIndex("by_status_trigger", q => q.eq("status", "active").eq("triggerType", triggerType)).take(500);
      for (const automation of automations) {
        const business = await ctx.db.get(automation.businessId);
        if (!business || zonedParts(now, business.timezone).hour !== SCAN_LOCAL_HOUR) continue;
        await ctx.scheduler.runAfter(0, internal.automations.internal.scanAutomation, { automationId: automation._id, day: dayKey(now, business.timezone), cursor: null });
        scheduled++;
      }
    }
    return scheduled;
  },
});

/** One page of contacts for one automation's scheduled trigger; reschedules itself until done. */
export const scanAutomation = internalMutation({
  args: { automationId: v.id("automations"), day: v.string(), cursor: v.union(v.string(), v.null()) },
  returns: v.null(),
  handler: async (ctx, { automationId, day, cursor }) => {
    const automation = await ctx.db.get(automationId);
    if (!automation || automation.status !== "active") return null;
    const business = await ctx.db.get(automation.businessId);
    if (!business) return null;
    const config = { ...(automation.triggerConfig as Record<string, unknown>), type: automation.triggerType };
    const page = await ctx.db.query("contacts").withIndex("by_business_created", q => q.eq("businessId", automation.businessId)).paginate({ cursor, numItems: SCAN_PAGE });
    for (const contact of page.page) {
      if (scheduledTriggerMatches(config, contact, day, business.timezone)) await startRun(ctx, { automation, contactId: contact._id });
    }
    if (!page.isDone) await ctx.scheduler.runAfter(0, internal.automations.internal.scanAutomation, { automationId, day, cursor: page.continueCursor });
    return null;
  },
});
