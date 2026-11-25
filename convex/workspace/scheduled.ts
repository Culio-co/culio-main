import type { Crons } from "convex/server";

/**
 * Agent B's cron registrations (spec §7.2, §8.6), called from convex/crons.ts.
 * Created empty by Agent A in A0.4; owned by Agent B from here on.
 */
export function registerWorkspaceCrons(crons: Crons): void {
  void crons;
}
