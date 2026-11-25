import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import { recordScan } from "./lib";

/** For the /l/[code] route (held back until a public entry point is approved). */
export const scan = internalMutation({
  args: { code: v.string() },
  returns: v.union(v.null(), v.object({ target: v.union(v.string(), v.null()), demo: v.boolean(), prefilledText: v.string() })),
  handler: async (ctx, { code }) => recordScan(ctx, code),
});
