import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { can } from "../core/permissions";
import { notify } from "../notifications/lib";
import { listActiveMembers } from "./lib";

/** Activates a member and alerts the other team managers once per activation. */
export async function activateMember(ctx: MutationCtx, fields: Omit<Doc<"businessMembers">, "_id" | "_creationTime" | "status" | "removedAt">) {
  const { businessId, userId } = fields;
  const rows = await ctx.db.query("businessMembers").withIndex("by_business_user", q =>
    q.eq("businessId", businessId).eq("userId", userId)).collect();
  const active = rows.find(row => row.status === "active");
  if (active) return active._id;
  const managers = (await listActiveMembers(ctx, businessId))
    .filter(row => row.userId !== userId && can(row.role, "team.manage")).map(row => row.userId);
  const previous = rows[0];
  if (previous) await ctx.db.patch(previous._id, { ...fields, status: "active", removedAt: undefined });
  const id = previous?._id ?? await ctx.db.insert("businessMembers", { ...fields, status: "active" });
  if (managers.length) await notify(ctx, {
    businessId, to: { userIds: managers }, type: "member_joined", title: "Team member joined",
    body: fields.name || fields.email, href: "/dashboard/settings/team",
  });
  return id;
}
