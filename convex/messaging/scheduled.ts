import type { Crons } from "convex/server";

/**
 * Agent A's cron registrations (spec §8.6), called from convex/crons.ts.
 * Phase 0 registers nothing. Engine crons (scheduled sends, campaign launches, automation
 * daily scan, segment recounts) are added here by their tasks.
 */
export function registerEngineCrons(crons: Crons): void {
  void crons;
}
