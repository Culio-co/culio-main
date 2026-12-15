import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { can, requirePermission } from "../core/tenancy";
import { listActiveMembers } from "../workspace/lib";

const scope = { businessId: v.id("businesses") };
const member = v.object({ value: v.string(), label: v.string() });

async function eligibleMembers(ctx: QueryCtx, businessId: Id<"businesses">) {
  return (await listActiveMembers(ctx, businessId))
    .filter(row => can(row.role, "inbox.manage"))
    .map(row => ({ value: row.userId, label: row.name }))
    .sort((a, b) => a.label.localeCompare(b.label) || a.value.localeCompare(b.value));
}

export const members = query({
  args: scope,
  returns: v.array(member),
  handler: async (ctx, { businessId }) => {
    await requirePermission(ctx, businessId, "inbox.manage");
    return eligibleMembers(ctx, businessId);
  },
});
