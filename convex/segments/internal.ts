import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation, type MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { recordSegmentSize } from "../analytics/snapshots";
import { iterateSegment } from "./lib";

// Spec §7.4 recount chain: 500 contacts per step. Each chain carries the segment's `updatedAt`
// as its version; an edit bumps updatedAt and starts a new chain, so stale chains stop.

export const RECOUNT_PAGE_SIZE = 500;

/** Marks the segment computing and starts a recount chain (unless one for this version is running). */
export async function scheduleRecount(ctx: MutationCtx, segmentId: Id<"segments">) {
  const segment = await ctx.db.get(segmentId);
  if (!segment || segment.archivedAt !== undefined) return;
  if (segment.countStatus === "computing") return;
  await ctx.db.patch(segmentId, { countStatus: "computing" });
  await ctx.scheduler.runAfter(0, internal.segments.internal.recount, { segmentId, version: segment.updatedAt, cursor: null, count: 0 });
}

export const recount = internalMutation({
  args: { segmentId: v.id("segments"), version: v.number(), cursor: v.union(v.string(), v.null()), count: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const segment = await ctx.db.get(args.segmentId);
    if (!segment || segment.updatedAt !== args.version || segment.archivedAt !== undefined) return null;
    const page = await iterateSegment(ctx, segment, args.cursor, RECOUNT_PAGE_SIZE);
    const count = args.count + page.contactIds.length;
    if (!page.done) {
      await ctx.scheduler.runAfter(0, internal.segments.internal.recount, { ...args, cursor: page.cursor, count });
      return null;
    }
    const at = Date.now();
    await ctx.db.patch(segment._id, { contactCount: count, countStatus: "fresh", countUpdatedAt: at });
    await recordSegmentSize(ctx, segment.businessId, segment._id, count, at);
    return null;
  },
});
