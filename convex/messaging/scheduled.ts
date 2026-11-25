import type { Crons } from "convex/server";
import { internal } from "../_generated/api";

/**
 * Agent A's cron registrations (spec §8.6), called from convex/crons.ts.
 * - Automation daily scan (§7.6): hourly; does work only for businesses at their local 08:00 that
 *   have an active inactivity or date-field automation.
 */
export function registerEngineCrons(crons: Crons): void {
  crons.hourly("automation daily scan", { minuteUTC: 5 }, internal.automations.internal.dailyScan, {});
}
