import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";
import { registerEngineCrons } from "./messaging/scheduled";
import { registerWorkspaceCrons } from "./workspace/scheduled";

const crons = cronJobs();

crons.interval("sync signup counter", { minutes: 1 }, internal.signupAlerts.reconcileCounter, {});

// Dashboard crons (docs/dashboard-technical-spec.md §8.6). Agent A registers engine crons in
// convex/messaging/scheduled.ts and Agent B workspace crons in convex/workspace/scheduled.ts;
// this file only composes them.
registerEngineCrons(crons);
registerWorkspaceCrons(crons);

export default crons;
