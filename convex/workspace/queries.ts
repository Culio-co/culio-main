import { v } from "convex/values";
import { query } from "../_generated/server";
import { requireUser, requireMember } from "../core/tenancy";
import { can } from "../core/permissions";
import { readUsage } from "../core/usage";
import { getEntitlements } from "../plans/lib";
import { coreBillingPeriod } from "../lib/billing";
import { getSettings, userWorkspaces } from "./lib";
import { tenancyTables } from "../schema/tenancy";
import { platformTables } from "../schema/platform";
import { channelType, lit } from "../schema/_shared";

const business = v.object({
  ...tenancyTables.businesses.validator.fields,
  _id: v.id("businesses"),
  _creationTime: v.number(),
});
const member = v.object({
  ...tenancyTables.businessMembers.validator.fields,
  _id: v.id("businessMembers"),
  _creationTime: v.number(),
});
const active = v.object({
  business,
  member,
  entitlements: v.object({
    plan: lit("trial", "starter", "growth", "pro", "business"),
    status: lit("trialing", "trial_expired", "active", "past_due"),
    trialEndsAt: v.optional(v.number()),
    billingFrequency: v.optional(coreBillingPeriod),
    features: v.record(v.string(), v.boolean()),
    limits: v.record(v.string(), v.union(v.number(), v.null())),
  }),
  usage: v.object({ ...platformTables.businessUsage.validator.fields, _id: v.optional(v.id("businessUsage")) }),
  settingsSummary: v.object({ requireCampaignApproval: v.boolean() }),
  billingNoticesAvailable: v.optional(v.boolean()),
  pricingAvailable: v.optional(v.boolean()),
  channelsSummary: v.array(v.object({ type: channelType, provider: v.string(), status: v.string() })),
});
export const current = query({
  args: {},
  returns: v.object({
    businesses: v.array(v.object({ _id: v.id("businesses"), name: v.string() })),
    active: v.union(active, v.null()),
  }),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const { businesses, activeId } = await userWorkspaces(ctx, user._id);
    if (!activeId) return { businesses, active: null };
    const { business, member } = await requireMember(ctx, activeId);
    const [{ billingFrequency, ...entitlements }, usage, settings, channels] = await Promise.all([
      getEntitlements(ctx, business),
      readUsage(ctx, activeId),
      getSettings(ctx, activeId),
      ctx.db
        .query("channels")
        .withIndex("by_business_type", (q) => q.eq("businessId", activeId))
        .collect(),
    ]);
    return {
      businesses,
      active: {
        business,
        member,
        entitlements: {
          ...entitlements,
          ...(billingFrequency && can(member.role, "billing.view") ? { billingFrequency } : {}),
        },
        usage: {
          _id: usage._id,
          businessId: usage.businessId,
          contactCount: usage.contactCount,
          smsCreditBalance: usage.smsCreditBalance,
          smsCreditsReserved: usage.smsCreditsReserved,
          period: usage.period,
          periodSmsSegments: usage.periodSmsSegments,
          periodWhatsappMessages: usage.periodWhatsappMessages,
          warnings: usage.warnings,
          updatedAt: usage.updatedAt,
        },
        settingsSummary: { requireCampaignApproval: settings.messaging.requireCampaignApproval },
        billingNoticesAvailable: true,
        pricingAvailable: true,
        channelsSummary: channels.map(({ type, provider, status }) => ({ type, provider, status })),
      },
    };
  },
});
