import { verificationEmail } from "./lib/verificationEmail";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

export const sendPasswordReset = internalAction({
    args: { email: v.string(), url: v.string(), attempt: v.optional(v.number()) },
    handler: async (ctx, { email, url, attempt = 0 }) => {
        const apiKey = process.env.RESEND_API_KEY;
        const from = process.env.RESEND_FROM;
        if (!apiKey || !from) throw new Error("Password-reset email delivery requires RESEND_API_KEY and RESEND_FROM.");
        const escape = (text: string) => text.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(url));
        const idempotencyKey = "password-reset-" + Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2, "0")).join("");
        try {
            const response = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
                body: JSON.stringify({ from, to: [email], subject: "Reset your Culio password",
                    text: `Reset your Culio password using this link: ${url}\n\nThis link expires in 30 minutes and can only be used once. If you didn't request this, ignore this email.`,
                    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:32px auto;color:#171717"><h1 style="font-size:24px">Reset your password</h1><p>We received a request to reset your Culio password.</p><p style="margin:28px 0"><a href="${escape(url)}" style="background:#ff742e;color:#fff;padding:14px 24px;border-radius:12px;text-decoration:none">Reset password</a></p><p>This link expires in 30 minutes and can only be used once.</p><p style="color:#777">If you didn't request this, you can ignore this email.</p></div>` }),
                signal: AbortSignal.timeout(15000),
            });
            if (!response.ok) {
                if ((response.status === 429 || response.status >= 500) && attempt < 3) {
                    await ctx.scheduler.runAfter(30000 * 2 ** attempt, internal.authEmails.sendPasswordReset, { email, url, attempt: attempt + 1 });
                    return;
                }
                throw new Error(`Password-reset email provider rejected request (${response.status}).`);
            }
        } catch (error) {
            if (error instanceof Error && error.message.startsWith("Password-reset email provider")) throw error;
            if (attempt < 3) await ctx.scheduler.runAfter(30000 * 2 ** attempt, internal.authEmails.sendPasswordReset, { email, url, attempt: attempt + 1 });
            else throw new Error("Password-reset email delivery failed after retries.");
        }
    },
});

export const sendVerificationCode = internalAction({
    args: { email: v.string(), otp: v.string(), type: v.optional(v.union(v.literal("email-verification"), v.literal("sign-in"))), attempt: v.optional(v.number()) },
    handler: async (ctx, { email, otp, type = "email-verification", attempt = 0 }) => {
        const apiKey = process.env.RESEND_API_KEY;
        const from = process.env.RESEND_FROM;
        if (!apiKey || !from) throw new Error("Verification email delivery requires RESEND_API_KEY and RESEND_FROM.");
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email + ":" + otp));
        const idempotencyKey = type + "-" + Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2, "0")).join("");
        try {
            const response = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
                body: JSON.stringify({ from, to: [email], ...verificationEmail(otp, process.env.SITE_URL!, type) }),
                signal: AbortSignal.timeout(15000),
            });
            if (!response.ok) {
                if ((response.status === 429 || response.status >= 500) && attempt < 3) {
                    await ctx.scheduler.runAfter(30000 * 2 ** attempt, internal.authEmails.sendVerificationCode, { email, otp, type, attempt: attempt + 1 });
                    return;
                }
                throw new Error(`Verification email provider rejected request (${response.status}).`);
            }
        } catch (error) {
            if (error instanceof Error && error.message.startsWith("Verification email provider")) throw error;
            if (attempt < 3) await ctx.scheduler.runAfter(30000 * 2 ** attempt, internal.authEmails.sendVerificationCode, { email, otp, type, attempt: attempt + 1 });
            else throw new Error("Verification email delivery failed after retries.");
        }
    },
});
