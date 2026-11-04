import { createClient, type AuthFunctions, type GenericCtx } from "@convex-dev/better-auth";
import { convex } from "@convex-dev/better-auth/plugins";
import { betterAuth } from "better-auth/minimal";
import { components, internal } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import { query } from "./_generated/server";
import authConfig from "./auth.config";
import { signupAlertsEnabled } from "./lib/signupAlertsEnabled";
const authFunctions: AuthFunctions = internal.auth;
export const authComponent = createClient<DataModel>(components.betterAuth, {
    authFunctions,
    triggers: { user: { onCreate: async (ctx, user) => {
        if (!signupAlertsEnabled()) return;
        const existing = await ctx.db.query("signupAlerts").withIndex("by_user", q => q.eq("userId", user._id)).unique();
        if (existing) return;
        const counter = await ctx.db.query("signupCounter").first();
        const number = (counter?.count ?? 0) + 1;
        if (counter) await ctx.db.patch(counter._id, { count: number });
        else await ctx.db.insert("signupCounter", { count: number });
        const alertId = await ctx.db.insert("signupAlerts", { userId: user._id, email: user.email, number, status: "pending", attempts: 0, createdAt: Date.now() });
        await ctx.scheduler.runAfter(0, internal.signupAlerts.send, { alertId });
    } } },
});
export const { onCreate, onUpdate, onDelete } = authComponent.triggersApi();
export const createAuth = (ctx: GenericCtx<DataModel>) => betterAuth({
    baseURL: process.env.SITE_URL!,
    trustedOrigins: ["https://culio.co", "https://www.culio.co"].includes(new URL(process.env.SITE_URL!).origin)
        ? ["https://culio.co", "https://www.culio.co"]
        : [new URL(process.env.SITE_URL!).origin],
    secret: process.env.BETTER_AUTH_SECRET!,
    database: authComponent.adapter(ctx),
    emailAndPassword: { enabled: true, requireEmailVerification: false, minPasswordLength: 8, maxPasswordLength: 128 },
    socialProviders: process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? {
        google: { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET, prompt: "select_account" },
    } : {},
    plugins: [convex({ authConfig })],
});
export const getCurrentUser = query({ args: {}, handler: async (ctx) => authComponent.getAuthUser(ctx) });
