import { internalAction, internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { components, internal } from "./_generated/api";
import { v } from "convex/values";
import { isCulioProductionDeployment, signupAlertsEnabled } from "./lib/signupAlertsEnabled";
import { hasPaidAccess } from "./lib/billing";
import { isAdminEmail } from "../src/lib/admin-access";
const args = { alertId: v.id("signupAlerts") };

export async function queueBillingAlert(ctx: MutationCtx, userId: string, message: string) {
    if (!signupAlertsEnabled()) return;
    const user: { email: string } | null = await ctx.runQuery(components.betterAuth.adapter.findOne, {
        model: "user", where: [{ field: "_id", value: userId }], select: ["email"],
    });
    if (!user || isAdminEmail(user.email, process.env.CULIO_ADMIN_EMAILS)) return;
    const alertId = await ctx.db.insert("signupAlerts", {
        userId, email: user.email, message, status: "pending", attempts: 0, createdAt: Date.now(),
    });
    await ctx.scheduler.runAfter(0, internal.signupAlerts.send, { alertId });
}

export async function syncSignupCounter(ctx: MutationCtx, updatePlans = false): Promise<number> {
    const now = Date.now();
    const paidUserIds = updatePlans
        ? new Set((await ctx.db.query("billing").collect())
            .filter(row => hasPaidAccess(row, now) || (row.paidTestUntil ?? 0) > now)
            .map(row => row.userId))
        : null;
    let count = 0;
    let cursor: string | null = null;
    for (;;) {
        const page: { page: { _id: string; email: string; plan?: "No Plan" | "Paid" }[]; isDone: boolean; continueCursor: string } = await ctx.runQuery(
            components.betterAuth.adapter.findMany,
            { model: "user", select: updatePlans ? ["_id", "email", "plan"] : ["_id", "email"], paginationOpts: { cursor, numItems: 256 } },
        );
        if (paidUserIds) {
            const users = page.page.flatMap(user => {
                const plan = paidUserIds.has(user._id) ? "Paid" : "No Plan";
                return user.plan === plan ? [] : [{ userId: user._id, plan } as const];
            });
            if (users.length) await ctx.runMutation(components.betterAuth.userPlans.update, { users });
        }
        count += page.page.filter(user => !isAdminEmail(user.email, process.env.CULIO_ADMIN_EMAILS)).length;
        if (page.isDone) break;
        cursor = page.continueCursor;
    }

    const counter = await ctx.db.query("signupCounter").first();
    if (!counter) await ctx.db.insert("signupCounter", { count });
    else if (counter.count !== count) await ctx.db.patch(counter._id, { count });
    return count;
}

export const reconcileCounter = internalMutation({
    args: {},
    handler: async ctx => {
        if (isCulioProductionDeployment()) return syncSignupCounter(ctx, true);
        return null;
    },
});

export const get = internalQuery({ args, handler: (ctx, { alertId }) => ctx.db.get(alertId) });
export const finish = internalMutation({
    args: { ...args, sent: v.boolean(), deliveredChats: v.array(v.string()) },
    handler: async (ctx, { alertId, sent, deliveredChats }) => {
        if (!signupAlertsEnabled()) return;
        const alert = await ctx.db.get(alertId);
        if (!alert || alert.status === "sent" || isAdminEmail(alert.email, process.env.CULIO_ADMIN_EMAILS)) return;
        const attempts = alert.attempts + 1;
        await ctx.db.patch(alertId, { attempts, deliveredChats, status: sent ? "sent" : attempts >= 5 ? "failed" : "pending" });
        if (!sent && attempts < 5) await ctx.scheduler.runAfter(30_000 * 2 ** (attempts - 1), internal.signupAlerts.send, { alertId });
    },
});
export const send = internalAction({
    args,
    handler: async (ctx, { alertId }) => {
        if (!signupAlertsEnabled()) return;
        const alert = await ctx.runQuery(internal.signupAlerts.get, { alertId });
        if (!alert || alert.status === "sent" || isAdminEmail(alert.email, process.env.CULIO_ADMIN_EMAILS)) return;
        const token = process.env.TELEGRAM_BOT_TOKEN;
        const chatIds = [...new Set((process.env.TELEGRAM_CHAT_ID ?? "").split(",").map(id => id.trim()).filter(Boolean))];
        const deliveredChats = [...(alert.deliveredChats ?? [])];
        if (token && chatIds.length) {
            for (const chatId of chatIds) {
                if (deliveredChats.includes(chatId)) continue;
                try {
                    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
                        method: "POST", headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ chat_id: chatId, text: alert.message ? `Culio: ${alert.message}\nAccount: ${alert.email}` : `1 new user ("${alert.email}") created an account on Culio, this is user number ${alert.number}` }),
                        signal: AbortSignal.timeout(10000),
                    });
                    const result = await response.json();
                    if (response.ok && result.ok === true) deliveredChats.push(chatId);
                } catch { console.error("Telegram notification could not be delivered."); }
            }
        } else console.error("Telegram credentials are not configured.");
        const sent = chatIds.length > 0 && chatIds.every(id => deliveredChats.includes(id));
        await ctx.runMutation(internal.signupAlerts.finish, { alertId, sent, deliveredChats });
    },
});
