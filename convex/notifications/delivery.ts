import { v } from "convex/values";
import { internalMutation, internalAction, internalQuery } from "../_generated/server";
import { internal } from "../_generated/api";
import { findActiveMember } from "../core/tenancy";
export const flush = internalMutation({
  args: { id: v.id("notificationPrefs") },
  handler: async (ctx, { id }) => {
    const prefs = await ctx.db.get(id);
    if (!prefs?.emailDigest) return;
    await ctx.db.patch(id, { emailDigest: undefined });
    await ctx.scheduler.runAfter(0, internal.notifications.delivery.send, {
      businessId: prefs.businessId,
      userId: prefs.userId,
      ...prefs.emailDigest,
      key: crypto.randomUUID(),
    });
  },
});
export const recipient = internalQuery({
  args: { businessId: v.id("businesses"), userId: v.string() },
  handler: async (ctx, { businessId, userId }) => (await findActiveMember(ctx, businessId, userId))?.email ?? null,
});
export const send = internalAction({
  args: {
    businessId: v.id("businesses"),
    userId: v.string(),
    titles: v.array(v.string()),
    count: v.number(),
    key: v.string(),
    attempt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const email: string | null = await ctx.runQuery(internal.notifications.delivery.recipient, {
      businessId: args.businessId,
      userId: args.userId,
    });
    if (!email) return;
    const { RESEND_API_KEY, RESEND_FROM } = process.env;
    if (!RESEND_API_KEY || !RESEND_FROM)
      throw new Error("Notification email delivery requires Resend configuration.");
    const attempt = args.attempt ?? 0;
    let response: Response | undefined;
    try {
      response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: {
          Authorization: "Bearer " + RESEND_API_KEY,
          "Content-Type": "application/json",
          "Idempotency-Key": args.key,
        },
        body: JSON.stringify({
          from: RESEND_FROM,
          to: [email],
          subject: `Culio · ${args.count} workspace notifications`,
          text: args.titles.join("\n"),
        }),
      });
    } catch {
      /* Retry transport failures using the same provider idempotency key. */
    }
    if (response?.ok) return;
    if (attempt < 3 && (!response || response.status === 429 || response.status >= 500)) {
      await ctx.scheduler.runAfter(30000 * 2 ** attempt, internal.notifications.delivery.send, {
        ...args,
        attempt: attempt + 1,
      });
      return;
    }
    throw new Error("Notification email delivery failed.");
  },
});
