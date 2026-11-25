import { v } from "convex/values";
import { mutation } from "../_generated/server";
import { recordScan } from "./lib";

/**
 * Public, unauthenticated entry point for `/l/<code>` (the documented exception to "every public
 * function calls requireMember": a QR code is opened by anonymous customers). It takes only the
 * code, records `capture.scanned` (no cookies, IP or other personal data) and returns the
 * redirect target and the prefilled text, both already printed in the QR code. Unknown or
 * archived codes return null, without revealing which business a code belonged to.
 */
export const scan = mutation({
  args: { code: v.string() },
  returns: v.union(v.null(), v.object({ target: v.union(v.string(), v.null()), demo: v.boolean(), prefilledText: v.string() })),
  handler: async (ctx, { code }) => recordScan(ctx, code),
});
