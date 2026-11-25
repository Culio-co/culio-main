import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { internalAction, internalMutation, internalQuery, mutation, query, type QueryCtx } from "../_generated/server";
import { audit, can, findActiveMember, requirePermission } from "../core/tenancy";
import { csvLine } from "../imports/fields";
import { fail } from "../lib/errors";
import { MINUTE } from "../lib/time";
import { notify } from "../notifications/lib";

const scope = { businessId: v.id("businesses") };
const jobArgs = { jobId: v.id("conversationExports") };
const exportHref = (id: Id<"conversationExports">) => "/dashboard/settings/data?conversationExport=" + id;

export const importHistory = query({
  args: { ...scope, paginationOpts: paginationOptsValidator },
  handler: async (ctx, { businessId, paginationOpts }) => {
    await requirePermission(ctx, businessId, "settings.manage");
    const result = await ctx.db.query("imports").withIndex("by_business", q => q.eq("businessId", businessId))
      .order("desc").paginate({ ...paginationOpts, numItems: Math.min(30, paginationOpts.numItems) });
    return { ...result, page: result.page.map(({ _id, fileName, status, counts, createdAt }) => ({ _id, fileName, status, counts, createdAt })) };
  },
});

export const startConversationExport = mutation({
  args: scope,
  handler: async (ctx, { businessId }) => {
    const { user } = await requirePermission(ctx, businessId, "settings.manage");
    const pending = await ctx.db.query("conversationExports").withIndex("by_user", q =>
      q.eq("businessId", businessId).eq("userId", user._id).eq("status", "pending")).first();
    if (pending) return pending._id;
    const jobId = await ctx.db.insert("conversationExports", { businessId, userId: user._id, status: "pending" });
    await ctx.scheduler.runAfter(0, internal.workspace.data.exportConversations, { jobId });
    await ctx.scheduler.runAfter(30 * MINUTE, internal.workspace.data.expire, { jobId, pendingOnly: true });
    return jobId;
  },
});

export const conversationExportStatus = query({
  args: { ...scope, reference: v.string() },
  handler: async (ctx, { businessId, reference }) => {
    const { user } = await requirePermission(ctx, businessId, "settings.manage");
    const id = ctx.db.normalizeId("conversationExports", reference);
    const job = id ? await ctx.db.get(id) : null;
    if (!job || job.businessId !== businessId || job.userId !== user._id || (job.expiresAt ?? Infinity) <= Date.now()) return null;
    return { status: job.status, count: job.count ?? null, url: job.file ? await ctx.storage.getUrl(job.file) : null };
  },
});

async function checkJob(ctx: QueryCtx, jobId: Id<"conversationExports">) {
  const job = await ctx.db.get(jobId);
  if (!job || job.status !== "pending") fail("NOT_FOUND", "Export unavailable.");
  const member = await findActiveMember(ctx, job.businessId, job.userId);
  const business = await ctx.db.get(job.businessId);
  if (!member || !can(member.role, "settings.manage") || !business || business.deletionRequestedAt)
    fail("FORBIDDEN", "Export permission required.");
  return job;
}

export const readConversations = internalQuery({
  args: { ...jobArgs, cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { jobId, cursor }) => {
    const { businessId } = await checkJob(ctx, jobId);
    const result = await ctx.db.query("conversations").withIndex("by_business_contact", q => q.eq("businessId", businessId))
      .paginate({ numItems: 100, cursor });
    const rows = await Promise.all(result.page.map(async row => {
      const contact = await ctx.db.get(row.contactId);
      const usable = contact?.businessId === businessId && contact.deletedAt === undefined;
      return [row._id, usable ? [contact.firstName, contact.lastName].filter(Boolean).join(" ") : "", usable ? contact.phone : "",
        row.status, row.lastChannel, new Date(row.createdAt).toISOString(), new Date(row.lastMessageAt).toISOString()];
    }));
    return { rows, cursor: result.continueCursor, done: result.isDone };
  },
});

export const publish = internalMutation({
  args: { ...jobArgs, file: v.id("_storage"), count: v.number() },
  handler: async (ctx, { jobId, file, count }) => {
    const { businessId, userId } = await checkJob(ctx, jobId);
    await ctx.db.patch(jobId, { status: "ready", file, count, expiresAt: Date.now() + 5 * MINUTE });
    await ctx.scheduler.runAfter(5 * MINUTE, internal.workspace.data.expire, { jobId });
    await audit(ctx, { businessId, actorType: "user", actorUserId: userId, action: "conversations.exported",
      entityType: "conversations", summary: "Exported " + count + " conversations.", metadata: { count } });
    await notify(ctx, { businessId, to: { userIds: [userId] }, type: "export_ready",
      title: "Your conversation export is ready", href: exportHref(jobId) });
  },
});

export const failExport = internalMutation({
  args: jobArgs,
  handler: async (ctx, { jobId }) => {
    const job = await ctx.db.get(jobId);
    if (job?.status !== "pending") return;
    await ctx.db.patch(jobId, { status: "failed", expiresAt: Date.now() + 5 * MINUTE });
    await ctx.scheduler.runAfter(5 * MINUTE, internal.workspace.data.expire, { jobId });
  },
});

export const expire = internalMutation({
  args: { ...jobArgs, pendingOnly: v.optional(v.boolean()) },
  handler: async (ctx, { jobId, pendingOnly }) => {
    const row = await ctx.db.get(jobId);
    if (!row || (pendingOnly && row.status !== "pending")) return;
    if (row.file) await ctx.storage.delete(row.file);
    await ctx.db.delete(jobId);
  },
});

export const exportConversations = internalAction({
  args: jobArgs,
  handler: async (ctx, { jobId }) => {
    let file: Id<"_storage"> | undefined;
    try {
      const parts = [csvLine(["Conversation", "Contact", "Phone", "Status", "Last channel", "Opened (UTC)", "Last activity (UTC)"])];
      const encoder = new TextEncoder();
      let cursor: string | null = null;
      let count = 0;
      let bytes = encoder.encode(parts[0]).length;
      for (;;) {
        const page: { rows: string[][]; cursor: string; done: boolean } = await ctx.runQuery(internal.workspace.data.readConversations, { jobId, cursor });
        const chunk = page.rows.map(csvLine).join("");
        bytes += encoder.encode(chunk).length;
        if (bytes > 15 * 1024 * 1024) fail("VALIDATION", "This export exceeds 15 MB.");
        parts.push(chunk);
        count += page.rows.length;
        if (page.done) break;
        cursor = page.cursor;
      }
      file = await ctx.storage.store(new Blob(parts, { type: "text/csv;charset=utf-8" }));
      await ctx.runMutation(internal.workspace.data.publish, { jobId, file, count });
    } catch (error) {
      if (file) await ctx.storage.delete(file);
      await ctx.runMutation(internal.workspace.data.failExport, { jobId });
      console.error("Conversation export failed", error instanceof Error ? error.name : "UnknownError");
    }
  },
});
