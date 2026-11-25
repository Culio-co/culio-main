import { query } from "../_generated/server";
import { v } from "convex/values";
import { requireMember } from "../core/tenancy";

export const setup = query({
  args: { businessId: v.id("businesses") },
  returns: v.object({
    profile: v.boolean(),
    channel: v.boolean(),
    contacts: v.boolean(),
    launch: v.boolean(),
    team: v.boolean(),
    review: v.boolean(),
  }),
  handler: async (ctx, { businessId }) => {
    const { business } = await requireMember(ctx, businessId);
    const [channels, contact, campaign, automation, invite, members, review] = await Promise.all([
      ctx.db
        .query("channels")
        .withIndex("by_business_type", (q) => q.eq("businessId", businessId))
        .collect(),
      ctx.db
        .query("contacts")
        .withIndex("by_business_setup", (q) =>
          q.eq("businessId", businessId).eq("isSample", false).eq("deletedAt", undefined),
        )
        .first(),
      Promise.all(
        (["running", "completed"] as const).map((status) =>
          ctx.db
            .query("campaigns")
            .withIndex("by_business_status", (q) => q.eq("businessId", businessId).eq("status", status))
            .filter((q) => q.neq(q.field("createdBy"), "system"))
            .first(),
        ),
      ),
      ctx.db
        .query("automations")
        .withIndex("by_business_status", (q) => q.eq("businessId", businessId).eq("status", "active"))
        .first(),
      ctx.db
        .query("invites")
        .withIndex("by_business", (q) => q.eq("businessId", businessId).eq("status", "pending"))
        .first(),
      ctx.db
        .query("businessMembers")
        .withIndex("by_business", (q) => q.eq("businessId", businessId).eq("status", "active"))
        .take(2),
      ctx.db
        .query("automations")
        .withIndex("by_business_status", (q) => q.eq("businessId", businessId).eq("status", "active"))
        .filter((q) =>
          q.or(q.eq(q.field("category"), "review_request"), q.eq(q.field("systemKey"), "review_request")),
        )
        .first(),
    ]);
    return {
      profile: Boolean(business.industry && business.timezone),
      channel: channels.some((c) => c.provider !== "demo" && c.status === "connected"),
      contacts: !!contact,
      launch: campaign.some(Boolean) || !!automation,
      team: !!invite || members.length > 1,
      review: !!review,
    };
  },
});
