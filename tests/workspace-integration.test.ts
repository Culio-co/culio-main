import { describe, expect, test, vi, afterEach } from "vitest";
import { api } from "../convex/_generated/api";
import { setupConvex, createUser, createWorkspace, addMember, expectAppError } from "./helpers/workspace";
import { getEntitlements, requireFeature, requireWithinLimit, requireCanSendLive } from "../convex/plans/lib";
import { getSettings, nextSendWindow } from "../convex/workspace/lib";
import { notify } from "../convex/notifications/lib";
import { createTask } from "../convex/tasks/lib";
import { canSendLive, requireContactCapacity, requireSegmentRuleAllowance } from "../convex/core/hooks";
import { catalog } from "../convex/lib/plans";

afterEach(() => vi.unstubAllEnvs());

describe("workspace foundation", () => {
  test("legacy onboarding bootstraps one tenant, membership, branch, settings and usage row", async () => {
    const t = setupConvex();
    const user = await createUser(t, "owner@example.org");
    expect(await user.as.mutation(api.workspace.mutations.bootstrap, {})).toBeNull();
    await user.as.mutation(api.onboarding.saveBusiness, {
      businessName: "Studio",
      city: "Accra",
      country: "GH",
      branches: 2,
    });
    const businessId = (await user.as.mutation(api.workspace.mutations.bootstrap, {}))!;
    expect(await user.as.mutation(api.workspace.mutations.bootstrap, {})).toBe(businessId);
    const current = await user.as.query(api.workspace.queries.current, {});
    expect(current.businesses).toHaveLength(1);
    expect(current.active?.channelsSummary.map(c => c.type).sort()).toEqual(["sms", "whatsapp"]);
    expect(await t.run(ctx => ctx.db.query("segments").withIndex("by_business", q => q.eq("businessId", businessId)).first())).toBeTruthy();
    expect(current.active).toMatchObject({
      business: { name: "Studio", timezone: "Africa/Accra" },
      member: { role: "owner" },
      entitlements: { plan: "trial" },
      usage: { contactCount: 0 },
    });
    await t.run(async (ctx) => {
      for (const table of ["businessMembers", "branches", "businessSettings", "businessUsage"] as const)
        expect(await ctx.db.query(table).collect()).toHaveLength(1);
    });
    expect(await user.as.query(api.home.queries.setup, { businessId })).toEqual({
      profile: false,
      channel: false,
      team: false,
      launch: false,
      contacts: false,
      review: false,
    });
  });
  test("profile and social steps persist independently before bootstrap", async () => {
    const t = setupConvex();
    const user = await createUser(t, "new@example.org");
    await user.as.mutation(api.onboarding.saveBusiness, {
      businessName: "Salon",
      city: "Accra",
      country: "GH",
      branches: 1,
    });
    await user.as.mutation(api.onboarding.saveContact, {
      phone: "+233241234567",
      industry: "Beauty",
      subcategory: "Hair",
      website: "https://example.org",
      timezone: "Africa/Accra",
    });
    await user.as.mutation(api.onboarding.saveSocials, {
      socials: { Instagram: "https://instagram.com/example" },
    });
    await expect(
      user.as.mutation(api.onboarding.saveSocials, { socials: { Instagram: "javascript:alert(1)" } }),
    ).rejects.toThrow();
    await user.as.mutation(api.workspace.mutations.bootstrap, {});
    expect((await user.as.query(api.workspace.queries.current, {})).active?.business).toMatchObject({
      industry: "Beauty",
      subcategory: "Hair",
      website: "https://example.org",
      socials: { Instagram: "https://instagram.com/example" },
    });
  });
  test("invited users bootstrap without onboarding and cannot access or switch to foreign businesses", async () => {
    const t = setupConvex();
    const owner = await createUser(t, "owner@example.org");
    const user = await createUser(t, "member@example.org");
    const first = await createWorkspace(t, owner);
    const second = await createWorkspace(t, owner);
    await addMember(t, first.businessId, user, "agent");
    expect(await user.as.mutation(api.workspace.mutations.bootstrap, {})).toBe(first.businessId);
    const foreign = { businessId: second.businessId };
    await expectAppError(user.as.mutation(api.workspace.mutations.setActiveBusiness, foreign), "NOT_FOUND");
    await expectAppError(
      user.as.mutation(api.workspace.mutations.addBusiness, { ...foreign, name: "New" }),
      "NOT_FOUND",
    );
    await expectAppError(
      owner.as.mutation(api.workspace.mutations.addBusiness, { ...foreign, name: "New" }),
      "PLAN_LIMIT",
    );
    await expectAppError(user.as.query(api.home.queries.setup, foreign), "NOT_FOUND");
    await expectAppError(user.as.mutation(api.home.mutations.dismissSetup, foreign), "NOT_FOUND");
    await expectAppError(user.as.mutation(api.home.mutations.acknowledgeWelcome, foreign), "NOT_FOUND");
    await expectAppError(
      user.as.mutation(api.home.mutations.dismissSetup, { businessId: first.businessId }),
      "FORBIDDEN",
    );
    const id = await addMember(t, second.businessId, user, "analyst");
    await user.as.mutation(api.workspace.mutations.setActiveBusiness, foreign);
    expect((await user.as.query(api.workspace.queries.current, {})).active?.member.role).toBe("analyst");
    await t.run((ctx) => ctx.db.patch(id, { status: "removed" }));
    expect((await user.as.query(api.workspace.queries.current, {})).active?.business._id).toBe(first.businessId);
  });
  test("entitlements follow the owner, enforce catalog limits and ignore production overrides", async () => {
    const t = setupConvex();
    const owner = await createUser(t, "owner@example.org");
    const { businessId } = await createWorkspace(t, owner, {
      businessOverrides: { trialEndsAt: 0 },
      settings: false,
    });
    vi.stubEnv("CULIO_DEV_PLAN", "pro");
    vi.stubEnv("CONVEX_CLOUD_URL", "https://production.example.org");
    await t.run(async (ctx) => {
      const business = (await ctx.db.get(businessId))!;
      expect(await canSendLive(ctx, business)).toBe(false);
      await expectAppError(requireContactCapacity(ctx, business, 101), "PLAN_LIMIT");
      await requireSegmentRuleAllowance(ctx, business, 2);
      await expectAppError(requireSegmentRuleAllowance(ctx, business, 3), "PLAN_LIMIT");
      expect(await getEntitlements(ctx, business)).toMatchObject({ plan: "trial", status: "trial_expired" });
      await expectAppError(requireCanSendLive(ctx, business), "PLAN_LIMIT");
      expect(await expectAppError(requireWithinLimit(ctx, business, "contacts", 101), "PLAN_LIMIT")).toMatchObject(
        { max: 100, recommendedPlan: "starter" },
      );
      expect(await expectAppError(requireFeature(ctx, business, "api_webhooks"), "PLAN_LIMIT")).toMatchObject({
        recommendedPlan: "pro",
      });
      const settings = await getSettings(ctx, businessId);
      expect((await getSettings(ctx, businessId))._id).toBe(settings._id);
      expect(nextSendWindow(settings, "UTC", Date.UTC(2026, 0, 1, 4))).toBe(Date.UTC(2026, 0, 1, 8));
    });
    expect(catalog("business").limits.contacts).toBeNull();
    vi.stubEnv("BILLING_DEV_CONTROLS", "true");
    vi.stubEnv("BACHS_ENVIRONMENT", "sandbox");
    vi.stubEnv("CONVEX_CLOUD_URL", "https://tremendous-corgi-22.convex.cloud");
    expect((await owner.as.query(api.workspace.queries.current, {})).active?.entitlements.plan).toBe("pro");
  });
  test("billing follows the owner across members and an enterprise owner can add an independent business", async () => {
    const t = setupConvex();
    const owner = await createUser(t, "owner@example.org");
    const viewer = await createUser(t, "viewer@example.org");
    const { businessId } = await createWorkspace(t, owner);
    await addMember(t, businessId, viewer, "analyst");
    const id = await t.run(ctx => ctx.db.insert("billing", {
      userId: owner.id, plan: "culio", status: "active", currentPeriodEnd: Date.now() + 86400000,
      frequency: "monthly", cancelAtPeriodEnd: false, eventCreatedAt: Date.now(), updatedAt: Date.now(),
    }));
    const viewerPlan = (await viewer.as.query(api.workspace.queries.current, {})).active?.entitlements;
    expect(viewerPlan?.plan).toBe("growth");
    expect(viewerPlan).not.toHaveProperty("billingFrequency");
    for (const frequency of ["monthly", "annual", "five-year"] as const) {
      await t.run(ctx => ctx.db.patch(id, { frequency }));
      expect((await owner.as.query(api.workspace.queries.current, {})).active?.entitlements).toMatchObject({
        plan: "growth", billingFrequency: frequency,
      });
    }
    await t.run(async ctx => {
      const business = (await ctx.db.get(businessId))!;
      expect(await canSendLive(ctx, business)).toBe(true);
      await requireSegmentRuleAllowance(ctx, business, 3);
      await ctx.db.patch(id, { plan: "enterprise" });
    });
    await expectAppError(viewer.as.mutation(api.workspace.mutations.addBusiness, { businessId, name: "West" }), "FORBIDDEN");
    const west = await owner.as.mutation(api.workspace.mutations.addBusiness, { businessId, name: "West" });
    expect((await owner.as.query(api.workspace.queries.current, {})).active).toMatchObject({
      business: { _id: west, name: "West" }, entitlements: { plan: "business" }, member: { role: "owner" },
    });
    await expectAppError(viewer.as.query(api.home.queries.setup, { businessId: west }), "NOT_FOUND");
  });

  test("notifications respect recipient, tenant, channel preferences and coalesce email digests", async () => {
    const t = setupConvex();
    const owner = await createUser(t, "owner@example.org");
    const agent = await createUser(t, "agent@example.org");
    const other = await createUser(t, "other@example.org");
    const { businessId } = await createWorkspace(t, owner);
    await addMember(t, businessId, agent, "agent");
    await t.run(async (ctx) => {
      await ctx.db.insert("notificationPrefs", {
        businessId,
        userId: agent.id,
        prefs: { billing_issue: { inApp: false, email: false, whatsapp: false } },
      });
      for (let i = 0; i < 2; i++)
        await notify(ctx, {
          businessId,
          to: { permission: "billing.view", userIds: [agent.id, other.id] },
          type: "billing_issue",
          title: "Payment failed",
          href: "/dashboard/billing",
        });
      const prefs = await ctx.db.query("notificationPrefs").collect();
      expect(prefs.find((p) => p.userId === owner.id)?.emailDigest?.count).toBe(2);
      expect(await ctx.db.system.query("_scheduled_functions").collect()).toHaveLength(1);
    });
    expect((await owner.as.query(api.notifications.queries.recent, { businessId })).unread).toBe(2);
    expect((await agent.as.query(api.notifications.queries.recent, { businessId })).items).toHaveLength(0);
    await expectAppError(other.as.query(api.notifications.queries.recent, { businessId }), "NOT_FOUND");
    await expectAppError(other.as.mutation(api.notifications.mutations.markAllRead, { businessId }), "NOT_FOUND");
    await owner.as.mutation(api.notifications.mutations.markAllRead, { businessId });
    expect((await owner.as.query(api.notifications.queries.recent, { businessId })).unread).toBe(0);
    await expectAppError(
      t.run((ctx) =>
        createTask(ctx, {
          businessId,
          type: "task",
          title: "Call back",
          dueAt: Date.now(),
          assigneeUserId: other.id,
          createdBy: owner.id,
        }),
      ),
      "NOT_FOUND",
    );
  });
});
