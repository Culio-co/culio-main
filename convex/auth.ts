import { createClient, type AuthFunctions, type GenericCtx } from "@convex-dev/better-auth";
import { requireActionCtx } from "@convex-dev/better-auth/utils";
import { convex } from "@convex-dev/better-auth/plugins";
import { betterAuth } from "better-auth/minimal";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { emailOTP } from "better-auth/plugins";
import { components, internal } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import { query } from "./_generated/server";
import authConfig from "./auth.config";
import { isCulioProductionDeployment, signupAlertsEnabled } from "./lib/signupAlertsEnabled";
import { syncSignupCounter } from "./signupAlerts";
import { isAdminEmail } from "../src/lib/admin-access";
const authFunctions: AuthFunctions = internal.auth;
export const authComponent = createClient<DataModel>(components.betterAuth, {
    authFunctions,
    triggers: {
        verification: { onCreate: async (ctx, record) => {
            if (!record.identifier.startsWith("email-verification-otp-") && !record.identifier.startsWith("sign-in-otp-")) return;
            // Convex indexes are not unique. Keep only the latest OTP for an email.
            let cursor: string | null = null;
            for (;;) {
                const result: { isDone: boolean; continueCursor: string } = await ctx.runMutation(components.betterAuth.adapter.deleteMany, {
                    input: { model: "verification", where: [
                        { field: "identifier", value: record.identifier },
                        { field: "_id", operator: "not_in", value: [record._id] },
                    ] },
                    paginationOpts: { cursor, numItems: 100 },
                });
                if (result.isDone) break;
                cursor = result.continueCursor;
            }
        } },
        user: {
            onCreate: async (ctx, user) => {
                await ctx.runMutation(components.betterAuth.userPlans.update, {
                    users: [{ userId: user._id, plan: "No Plan" }],
                });
                if (!isCulioProductionDeployment()) return;
                if (isAdminEmail(user.email, process.env.CULIO_ADMIN_EMAILS)) return;
                const number = await syncSignupCounter(ctx);
                if (!signupAlertsEnabled()) return;
                const existing = await ctx.db.query("signupAlerts").withIndex("by_user", q => q.eq("userId", user._id))
                    .filter(q => q.eq(q.field("message"), undefined)).unique();
                if (existing) return;
                const alertId = await ctx.db.insert("signupAlerts", { userId: user._id, email: user.email, number, status: "pending", attempts: 0, createdAt: Date.now() });
                await ctx.scheduler.runAfter(0, internal.signupAlerts.send, { alertId });
            },
            onDelete: async ctx => {
                if (!isCulioProductionDeployment()) return;
                await ctx.scheduler.runAfter(0, internal.signupAlerts.reconcileCounter, {});
            },
        },
    },
});
export const { onCreate, onUpdate, onDelete } = authComponent.triggersApi();
const productionOrigins = ["https://app.culio.co", "https://culio.co", "https://www.culio.co"];
export const createAuth = (ctx: GenericCtx<DataModel>) => betterAuth({
    baseURL: process.env.SITE_URL!,
    // SITE_URL is the app origin (https://app.culio.co in production). The marketing origins stay trusted
    // so sign-in keeps working while SITE_URL moves from culio.co to app.culio.co.
    trustedOrigins: productionOrigins.includes(new URL(process.env.SITE_URL!).origin)
        ? productionOrigins
        : [new URL(process.env.SITE_URL!).origin],
    secret: process.env.BETTER_AUTH_SECRET!,
    // A used or expired OAuth state may no longer contain its original error callback.
    onAPIError: { errorURL: new URL("/sign-in?provider=oauth", process.env.SITE_URL!).href },
    database: authComponent.adapter(ctx),
    hooks: {
        before: createAuthMiddleware(async request => {
            const sending = request.path === "/email-otp/send-verification-otp" && request.body?.type === "sign-in";
            if (!sending && request.path !== "/sign-in/email-otp") return;
            if (typeof request.body?.email !== "string") return;
            // Signup verification establishes ownership of the account's original password.
            const account = await request.context.internalAdapter.findUserByEmail(request.body.email.toLowerCase());
            if (account?.user.emailVerified) return;
            if (sending) return request.json({ success: true });
            throw new APIError("BAD_REQUEST", { code: "INVALID_OTP", message: "Invalid OTP" });
        }),
    },
    emailAndPassword: {
        enabled: true, requireEmailVerification: true, minPasswordLength: 8, maxPasswordLength: 128,
        resetPasswordTokenExpiresIn: 1800,
        revokeSessionsOnPasswordReset: true,
        sendResetPassword: async ({ user, url }) => {
            await requireActionCtx(ctx).scheduler.runAfter(0, internal.authEmails.sendPasswordReset, { email: user.email, url });
        },
    },
    emailVerification: { autoSignInAfterVerification: true, sendOnSignIn: true, sendOnSignUp: true },
    rateLimit: { enabled: true, storage: "database", customRules: {
        "/email-otp/send-verification-otp": { window: 60, max: 3 },
        "/email-otp/verify-email": { window: 60, max: 5 },
    } },
    socialProviders: {
        ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? {
            google: { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET, prompt: "select_account" as const },
        } : {}),
        ...(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET ? {
            microsoft: {
                clientId: process.env.MICROSOFT_CLIENT_ID,
                clientSecret: process.env.MICROSOFT_CLIENT_SECRET,
                tenantId: "common",
                disableDefaultScope: true,
                scope: ["openid", "profile", "email"],
                prompt: "select_account" as const,
                disableProfilePhoto: true,
            },
        } : {}),
    },
    plugins: [convex({ authConfig }), emailOTP({
        otpLength: 6,
        expiresIn: 600,
        allowedAttempts: 5,
        storeOTP: "hashed",
        overrideDefaultEmailVerification: true,
        disableSignUp: true,
        rateLimit: { window: 60, max: 5 },
        sendVerificationOTP: async ({ email, otp, type }) => {
            if (type !== "email-verification" && type !== "sign-in") throw new Error("This OTP flow is not enabled.");
            await requireActionCtx(ctx).scheduler.runAfter(0, internal.authEmails.sendVerificationCode, { email, otp, type });
        },
    })],
});
export const getCurrentUser = query({ args: {}, handler: async (ctx) => authComponent.getAuthUser(ctx) });
