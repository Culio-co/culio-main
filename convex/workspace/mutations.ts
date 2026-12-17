import { v } from "convex/values";
import { mutation, type MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { requireUser, requireMember, requirePermission, type AuthUser } from "../core/tenancy";
import { ensureDemoChannels } from "../channels/lib";
import { seedSystemSegments } from "../segments/lib";
import { activateMember } from "./members";
import { getUsage } from "../core/usage";
import { requireWithinLimit } from "../plans/lib";
import { fail } from "../lib/errors";
import { billingSummaryForUser } from "../billing";
import { queueBillingAlert } from "../signupAlerts";
import { signupAlertsEnabled } from "../lib/signupAlertsEnabled";
import { TRIAL_DAYS } from "../lib/plans";
import { getSettings, userWorkspaces } from "./lib";

async function setActive(ctx: MutationCtx, userId: string, businessId: Id<"businesses">) {
  const state = await ctx.db
    .query("userState")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .unique();
  if (state) await ctx.db.patch(state._id, { activeBusinessId: businessId });
  else await ctx.db.insert("userState", { userId, activeBusinessId: businessId });
}
export const setActiveBusiness = mutation({
  args: { businessId: v.id("businesses") },
  returns: v.null(),
  handler: async (ctx, { businessId }) => {
    const { user } = await requireMember(ctx, businessId, { allowLocked: true });
    await setActive(ctx, user._id, businessId);
    return null;
  },
});
export const bootstrap = mutation({
  args: {},
  returns: v.union(v.id("businesses"), v.null()),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const { activeId } = await userWorkspaces(ctx, user._id);
    if (activeId) {
      await requireMember(ctx, activeId);
      return activeId;
    }
    const profile = await ctx.db
      .query("onboarding")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .unique();
    if (!profile) return null;
    const priorWorkspace = signupAlertsEnabled()
      ? await ctx.db.query("businesses").withIndex("by_owner", (q) => q.eq("ownerUserId", user._id)).first()
      : null;
    const businessId = await createWorkspace(ctx, user, {
      name: profile.businessName,
      phone: profile.phone,
      city: profile.city,
      country: profile.country,
      currency: profile.country === "GH" ? "GHS" : "USD",
      timezone: profile.timezone ?? (profile.country === "GH" ? "Africa/Accra" : "UTC"),
      industry: profile.industry,
      subcategory: profile.subcategory,
      website: profile.website,
      socials: profile.socials,
      mainGoal: profile.mainGoal,
    });
    if (signupAlertsEnabled() && !priorWorkspace) {
      const billing = await billingSummaryForUser(ctx, user._id, user.email);
      if (!billing.hasAccess && billing.status !== "past_due") {
        await queueBillingAlert(ctx, user._id, `Free trial started for ${profile.businessName} (${TRIAL_DAYS} days).`);
      }
    }
    return businessId;
  },
});

type BusinessProfile = Pick<
  Doc<"businesses">,
  | "name"
  | "country"
  | "currency"
  | "city"
  | "timezone"
  | "phone"
  | "industry"
  | "subcategory"
  | "website"
  | "socials"
  | "mainGoal"
>;
async function createWorkspace(ctx: MutationCtx, user: AuthUser, profile: BusinessProfile) {
  const now = Date.now();
  const businessId = await ctx.db.insert("businesses", {
    ...profile,
    ownerUserId: user._id,
    trialEndsAt: now + TRIAL_DAYS * 86400000,
    sampleDataLoaded: false,
    updatedAt: now,
    createdAt: now,
  });
  const branch = await ctx.db.insert("branches", {
    businessId,
    name: "Main branch",
    isDefault: true,
    createdAt: now,
  });
  await activateMember(ctx, {
    businessId,
    userId: user._id,
    role: "owner",
    email: user.email,
    name: user.name,
    branchIds: [branch],
    createdAt: now,
  });
  await getSettings(ctx, businessId);
  await getUsage(ctx, businessId);
  await ensureDemoChannels(ctx, businessId);
  await seedSystemSegments(ctx, businessId);
  await setActive(ctx, user._id, businessId);
  return businessId;
}

export const addBusiness = mutation({
  args: { businessId: v.id("businesses"), name: v.string() },
  returns: v.id("businesses"),
  handler: async (ctx, { businessId, name }) => {
    const { user, business } = await requirePermission(ctx, businessId, "billing.manage");
    if (!name.trim() || name.trim().length > 120)
      fail("VALIDATION", "Enter a business name of up to 120 characters.");
    const owned = await ctx.db
      .query("businesses")
      .withIndex("by_owner", (q) => q.eq("ownerUserId", user._id))
      .collect();
    await requireWithinLimit(ctx, business, "businesses", owned.length + 1);
    const { country, city, timezone, currency } = business;
    return createWorkspace(ctx, user, { name: name.trim(), country, city, timezone, currency });
  },
});
