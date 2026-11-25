import type { Crons } from "convex/server";
import { internal } from "../_generated/api";

export function registerWorkspaceCrons(crons: Crons): void {
  crons.interval("check workspace usage", { hours: 1 }, internal.plans.internal.usageSweep, { cursor: null });
  crons.interval("notify overdue Inbox replies", { minutes: 5 }, internal.inbox.internal.slaSweep, {});
  crons.interval("notify due follow-ups", { minutes: 5 }, internal.tasks.internal.dueSweep, {});
}
