import type { Crons } from "convex/server";
import { internal } from "../_generated/api";

/**
 * Agent A's cron registrations (spec §8.6), called from convex/crons.ts.
 * - Automation daily scan (§7.6): hourly; does work only for businesses at their local 08:00 that
 *   have an active inactivity or date-field automation.
 * - Integrations cleanup (§7.10): hourly; deletes expired rate-limit rows and webhook deliveries
 *   older than 30 days and provider webhook ids older than 30 days (bounded batches).
 */
export function registerEngineCrons(crons: Crons): void {
  crons.hourly("automation daily scan", { minuteUTC: 5 }, internal.automations.internal.dailyScan, {});
  crons.hourly("integrations cleanup", { minuteUTC: 35 }, internal.integrations.internal.cleanup, {});
}
