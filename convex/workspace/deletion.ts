import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, internalQuery, mutation } from "../_generated/server";
import { audit, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { MINUTE } from "../lib/time";
import { lit } from "../schema/_shared";

const scope = { businessId: v.id("businesses") };

export const request = mutation({
  args: { ...scope, confirmation: v.string() },
  handler: async (ctx, { businessId, confirmation }) => {
    const { business, user, member } = await requirePermission(ctx, businessId, "settings.manage", { allowLocked: true });
    if (member.role !== "owner" || user._id !== business.ownerUserId) fail("FORBIDDEN", "Only the workspace owner can request deletion.");
    if (business.deletionRequestedAt !== undefined) return;
    if (confirmation !== "DELETE " + business.name) fail("VALIDATION", "Type the confirmation exactly as shown.");
    const requestedAt = Date.now();
    await ctx.db.patch(businessId, { deletionRequestedAt: requestedAt, deletionRequestedBy: user._id,
      deletionNoticeStatus: "pending", updatedAt: requestedAt });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "workspace.deletion_requested",
      entityType: "business", entityId: businessId, summary: "Workspace deletion requested. Workspace set to read-only." });
    await ctx.scheduler.runAfter(0, internal.workspace.deletion.emailSupport, { businessId, requestedAt });
  },
});

const notice = { ...scope, requestedAt: v.number() };
export const pendingNotice = internalQuery({
  args: notice,
  handler: async (ctx, { businessId, requestedAt }) => {
    const row = await ctx.db.get(businessId);
    return row?.deletionRequestedAt === requestedAt && row.deletionNoticeStatus === "pending" ? { name: row.name } : null;
  },
});

export const setNoticeStatus = internalMutation({
  args: { ...notice, status: lit("sent", "failed") },
  handler: async (ctx, { businessId, requestedAt, status }) => {
    const row = await ctx.db.get(businessId);
    if (row?.deletionRequestedAt === requestedAt && row.deletionNoticeStatus === "pending")
      await ctx.db.patch(businessId, { deletionNoticeStatus: status });
  },
});

export const emailSupport = internalAction({
  args: { ...notice, retry: v.optional(v.number()) },
  handler: async (ctx, { retry = 0, ...args }) => {
    const row: { name: string } | null = await ctx.runQuery(internal.workspace.deletion.pendingNotice, args);
    if (!row) return;
    const { RESEND_API_KEY, RESEND_FROM } = process.env;
    if (!RESEND_API_KEY || !RESEND_FROM) {
      await ctx.runMutation(internal.workspace.deletion.setNoticeStatus, { ...args, status: "failed" });
      return;
    }
    let response: Response | undefined;
    try {
      response = await fetch("https://api.resend.com/emails", {
        method: "POST", signal: AbortSignal.timeout(15000),
        headers: { Authorization: "Bearer " + RESEND_API_KEY, "Content-Type": "application/json",
          "Idempotency-Key": "workspace-deletion-" + args.businessId + "-" + args.requestedAt },
        body: JSON.stringify({ from: RESEND_FROM, to: ["contact@culio.co"], subject: "Workspace deletion request",
          text: "The owner requested deletion for " + row.name + " (workspace " + args.businessId + "). Review its audit log and billing before taking action." }),
      });
    } catch { /* A network failure may have accepted the first request. Reuse the key. */ }
    if (response?.ok) {
      await ctx.runMutation(internal.workspace.deletion.setNoticeStatus, { ...args, status: "sent" });
    } else if (retry < 3 && (!response || response.status === 429 || response.status >= 500)) {
      await ctx.scheduler.runAfter(MINUTE * 2 ** retry, internal.workspace.deletion.emailSupport, { ...args, retry: retry + 1 });
    } else {
      await ctx.runMutation(internal.workspace.deletion.setNoticeStatus, { ...args, status: "failed" });
    }
  },
});
