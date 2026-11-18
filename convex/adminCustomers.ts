import { ConvexError, v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { query, mutation, type QueryCtx, type MutationCtx } from "./_generated/server";
import { components, internal } from "./_generated/api";
import { authComponent } from "./auth";
import { isAdminEmail, isApprovedAdmin } from "../src/lib/admin-access";
import { effectivePaidAccess } from "./lib/billing";
import { developmentBillingEnabled } from "./lib/developmentBilling";
import { freeCheckoutAllowed } from "./lib/freeCheckout";
import { latestFreeCheckoutAccess } from "./freeCheckout";
import { confirmationMatches, customerPlan, deletionBlock, type CustomerPage, type CustomerRecord } from "./lib/customerAdmin";

async function requireAdmin(ctx: QueryCtx | MutationCtx) {
  const user = await authComponent.safeGetAuthUser(ctx);
  if (!isApprovedAdmin(user ?? null, process.env.CULIO_ADMIN_EMAILS)) {
    throw new ConvexError({ code: "FORBIDDEN", message: "Admin access is required. Check the approved accounts in Convex." });
  }
  return user!;
}

type CustomerIdentity = { _id: string; name: string; email: string; emailVerified: boolean; createdAt: number };

async function customerRecord(ctx: QueryCtx, user: CustomerIdentity, actorId: string, number: number): Promise<CustomerRecord> {
  const [profile, billing, checkouts, freeTests] = await Promise.all([
    ctx.db.query("onboarding").withIndex("by_user", q => q.eq("userId", user._id)).unique(),
    ctx.db.query("billing").withIndex("by_user", q => q.eq("userId", user._id)).unique(),
    ctx.db.query("billingCheckouts").withIndex("by_user", q => q.eq("userId", user._id)).take(100),
    ctx.db.query("billingFreeTests").withIndex("by_user", q => q.eq("userId", user._id)).take(100),
  ]);
  const now = Date.now();
  const override = developmentBillingEnabled() ? billing?.devAccessOverride : undefined;
  const paid = effectivePaidAccess(billing, developmentBillingEnabled(), now);
  const freeTest = override === undefined && !paid && freeCheckoutAllowed(user.email)
    ? await latestFreeCheckoutAccess(ctx, user._id, user.email.toLowerCase()) : null;
  const testUntil = override === undefined && !paid ? Math.max(freeTest?.accessUntil ?? 0, billing?.paidTestUntil ?? 0) : 0;
  const hasTestAccess = testUntil > now;
  const hasAccess = paid || hasTestAccess;
  const prepaid = (billing?.prepaidUntil ?? 0) > now;
  const openCheckout = [...checkouts, ...freeTests].some(row => ["creating", "ready", "unknown"].includes(row.state) && row.expiresAt > now);
  return {
    id: user._id, number, name: user.name, email: user.email, emailVerified: user.emailVerified, joinedAt: user.createdAt,
    business: profile ? { name: profile.businessName, country: profile.country, city: profile.city, branches: profile.branches,
      phone: profile.phone ?? null, completedAt: profile.completedAt ?? null, currentStep: profile.currentStep } : null,
    plan: customerPlan(hasAccess, billing?.plan),
    status: override !== undefined ? override ? "active" : "inactive" : hasAccess ? "active" : billing?.status === "active" ? "expired" : billing?.status ?? "inactive",
    hasAccess, billingStatus: billing?.status ?? "inactive", frequency: billing?.frequency ?? null,
    accessUntil: override !== undefined ? null : hasTestAccess ? testUntil
      : prepaid ? Math.max(billing?.prepaidUntil ?? 0, billing?.status === "active" ? billing.currentPeriodEnd ?? 0 : 0) : billing?.currentPeriodEnd ?? null,
    cancelAtPeriodEnd: billing?.cancelAtPeriodEnd ?? false,
    deletionBlocked: deletionBlock({ id: user._id, email: user.email }, actorId,
      isApprovedAdmin({ email: user.email, emailVerified: true }, process.env.CULIO_ADMIN_EMAILS), billing, openCheckout),
  };
}

export const list = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }): Promise<CustomerPage> => {
    const admin = await requireAdmin(ctx);
    const result = await ctx.runQuery(components.betterAuth.adapter.findMany, {
      model: "user", select: ["_id", "name", "email", "emailVerified", "createdAt"],
      sortBy: { field: "createdAt", direction: "desc" },
      paginationOpts: { cursor: paginationOpts.cursor, numItems: Math.min(50, Math.max(1, paginationOpts.numItems)) },
    });
    let total = 0;
    const numbers = new Map<string, number>();
    let countCursor: string | null = null;
    for (;;) {
      const batch: { page: { _id: string; email: string }[]; continueCursor: string; isDone: boolean } = await ctx.runQuery(components.betterAuth.adapter.findMany, {
        model: "user", select: ["_id", "email"], sortBy: { field: "createdAt", direction: "asc" }, paginationOpts: { cursor: countCursor, numItems: 256 },
      });
      for (const user of batch.page) if (!isAdminEmail(user.email, process.env.CULIO_ADMIN_EMAILS)) numbers.set(user._id, ++total);
      if (batch.isDone) break;
      countCursor = batch.continueCursor;
    }
    return {
      page: await Promise.all((result.page as CustomerIdentity[]).filter(user => !isAdminEmail(user.email, process.env.CULIO_ADMIN_EMAILS)).map(user => customerRecord(ctx, user, admin._id, numbers.get(user._id)!))),
      continueCursor: result.continueCursor, isDone: result.isDone, total,
    };
  },
});

export const deleteCustomer = mutation({
  args: { userId: v.string(), confirmationEmail: v.string() },
  handler: async (ctx, args): Promise<{ deleted: true }> => {
    const admin = await requireAdmin(ctx);
    const user = await ctx.runQuery(components.betterAuth.adapter.findOne, {
      model: "user", where: [{ field: "_id", value: args.userId }],
    });
    if (!user) throw new ConvexError({ code: "NOT_FOUND", message: "This customer no longer exists. Refresh the list." });
    if (!confirmationMatches(user.email, args.confirmationEmail)) throw new ConvexError({ code: "CONFIRMATION", message: "Enter the customer's email to confirm deletion." });
    const billing = await ctx.db.query("billing").withIndex("by_user", q => q.eq("userId", args.userId)).unique();
    const localTables = ["billing", "billingCheckouts", "billingFreeTests", "billingPayments", "onboarding", "agentPreviewUsage", "signupAlerts"] as const;
    const groups = await Promise.all(localTables.map(table => ctx.db.query(table).withIndex("by_user", q => q.eq("userId", args.userId)).take(2001)));
    const openCheckout = groups.some(rows => rows.some(row => "state" in row && "expiresAt" in row
      && ["creating", "ready", "unknown"].includes(row.state) && row.expiresAt > Date.now()));
    const blocked = deletionBlock({ id: args.userId, email: user.email }, admin._id,
      isApprovedAdmin({ email: user.email, emailVerified: true }, process.env.CULIO_ADMIN_EMAILS), billing, openCheckout);
    if (blocked) throw new ConvexError({ code: "DELETE_BLOCKED", message: blocked });
    let removed = groups.reduce((sum, rows) => sum + rows.length, 0);
    if (removed > 2000) throw new ConvexError("This account needs a larger data cleanup. No data was deleted.");

    // All component and application writes are part of this Convex transaction.
    // If any cleanup fails, the complete deletion rolls back.
    for (const rows of groups) for (const row of rows) await ctx.db.delete(row._id);
    const authModels = ["session", "account", "twoFactor", "oauthAccessToken", "oauthConsent", "oauthApplication"] as const;
    for (const model of authModels) {
      let cursor: string | null = null;
      for (;;) {
        const batch: { count: number; isDone: boolean; continueCursor: string } = await ctx.runMutation(components.betterAuth.adapter.deleteMany, {
          input: { model, where: [{ field: "userId", value: args.userId }] },
          paginationOpts: { cursor, numItems: 100 },
        });
        removed += batch.count;
        if (removed > 2000) throw new ConvexError("This account needs a larger data cleanup. No data was deleted.");
        if (batch.isDone) break;
        cursor = batch.continueCursor;
      }
    }
    const identifiers = [user.email, `email-verification-otp-${user.email}`, `forget-password-otp-${user.email}`, `sign-in-otp-${user.email}`];
    for (const where of [
      [{ field: "identifier" as const, operator: "in" as const, value: identifiers }],
      [{ field: "value" as const, value: args.userId }],
    ]) {
      let cursor: string | null = null;
      for (;;) {
        const batch: { count: number; isDone: boolean; continueCursor: string } = await ctx.runMutation(components.betterAuth.adapter.deleteMany, {
          input: { model: "verification", where }, paginationOpts: { cursor, numItems: 100 },
        });
        removed += batch.count;
        if (removed > 2000) throw new ConvexError("This account needs a larger data cleanup. No data was deleted.");
        if (batch.isDone) break;
        cursor = batch.continueCursor;
      }
    }
    await ctx.runMutation(components.betterAuth.adapter.deleteOne, {
      input: { model: "user", where: [{ field: "_id", value: args.userId }] },
    });
    await ctx.scheduler.runAfter(0, internal.signupAlerts.reconcileCounter, {});
    return { deleted: true };
  },
});
