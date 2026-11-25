import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { dayKey } from "../lib/time";

/** One replaceable workspace-local measurement per segment and day. */
export async function recordSegmentSize(ctx: MutationCtx, businessId: Id<"businesses">, segmentId: Id<"segments">, size: number, at: number) {
  const business = await ctx.db.get(businessId);
  if (!business) return;
  const day = dayKey(at, business.timezone);
  const metric = "segment_size";
  const dim = "segment:" + segmentId;
  const shard = -2;
  const stored = await ctx.db.query("statsDaily").withIndex("by_key", q =>
    q.eq("businessId", businessId).eq("metric", metric).eq("dim", dim).eq("day", day).eq("shard", shard)).unique();
  if (stored) await ctx.db.patch(stored._id, { sum: size });
  else await ctx.db.insert("statsDaily", { businessId, metric, dim, day, shard, count: 1, sum: size });
}
