import { v } from "convex/values";
import {
  query,
  internalQuery,
  internalMutation,
  type QueryCtx,
} from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { businessId, selection, contactPage } from "./lib";
import {
  requirePermission,
  audit,
  findActiveMember,
  can,
} from "../core/tenancy";
import { requireContact } from "../core/contacts";
import { internal } from "../_generated/api";
import { notify } from "../notifications/lib";
import { fail } from "../lib/errors";

const jobId = v.id("contactExports");
async function access(
  ctx: QueryCtx,
  businessId: Id<"businesses">,
  jobId?: Id<"contactExports">,
) {
  if (!jobId) {
    const { business, user } = await requirePermission(
      ctx,
      businessId,
      "contacts.export",
    );
    return { business, userId: user._id };
  }
  const job = await ctx.db.get(jobId);
  if (!job || job.businessId !== businessId || job.status !== "pending")
    fail("NOT_FOUND", "Export unavailable.");
  const member = await findActiveMember(ctx, businessId, job.userId);
  if (!member || !can(member.role, "contacts.export"))
    fail("FORBIDDEN", "Export permission required.");
  const business = await ctx.db.get(businessId);
  if (!business) fail("NOT_FOUND", "Workspace unavailable.");
  return { business, userId: job.userId };
}
export const readPage = internalQuery({
  args: {
    businessId,
    selection,
    cursor: v.union(v.string(), v.null()),
    offset: v.number(),
    jobId: v.optional(jobId),
  },
  handler: async (ctx, a) => {
    const { business } = await access(ctx, a.businessId, a.jobId);
    if ("ids" in a.selection) {
      const ids = [...new Set(a.selection.ids)];
      const rows = await Promise.all(
        ids
          .slice(a.offset, a.offset + 200)
          .map((id) => requireContact(ctx, id, a.businessId)),
      );
      return { rows, cursor: null, done: a.offset + 200 >= ids.length };
    }
    const page = await contactPage(ctx, business, a.selection.filters, {
      numItems: 200,
      cursor: a.cursor,
    });
    return { rows: page.page, cursor: page.continueCursor, done: page.isDone };
  },
});
export const expire = internalMutation({
  args: { file: v.optional(v.id("_storage")), jobId: v.optional(jobId) },
  handler: async (ctx, a) => {
    if (a.file) await ctx.storage.delete(a.file);
    if (a.jobId && (await ctx.db.get(a.jobId))) await ctx.db.delete(a.jobId);
  },
});
export const publish = internalMutation({
  args: {
    businessId,
    file: v.id("_storage"),
    count: v.number(),
    jobId: v.optional(jobId),
  },
  handler: async (ctx, a) => {
    const { userId } = await access(ctx, a.businessId, a.jobId);
    const expiresAt = Date.now() + 5 * 60000;
    await ctx.scheduler.runAt(expiresAt, internal.contacts.exportData.expire, {
      file: a.file,
      jobId: a.jobId,
    });
    await audit(ctx, {
      businessId: a.businessId,
      actorType: "user",
      actorUserId: userId,
      action: "contacts.exported",
      entityType: "contacts",
      summary: `Exported ${a.count} contacts.`,
      metadata: { count: a.count },
    });
    if (a.jobId) {
      await ctx.db.patch(a.jobId, {
        status: "ready",
        file: a.file,
        count: a.count,
        expiresAt,
      });
      await notify(ctx, {
        businessId: a.businessId,
        to: { userIds: [userId] },
        type: "export_ready",
        title: "Your contact export is ready",
        href: "/dashboard/contacts?export=" + a.jobId,
      });
    }
    return { url: await ctx.storage.getUrl(a.file), expiresAt, count: a.count };
  },
});
export const failed = internalMutation({
  args: { jobId },
  handler: async (ctx, { jobId }) => {
    const job = await ctx.db.get(jobId);
    if (job?.status !== "pending") return;
    await ctx.db.patch(jobId, { status: "failed" });
    await ctx.scheduler.runAfter(300000, internal.contacts.exportData.expire, {
      jobId,
    });
    await notify(ctx, {
      businessId: job.businessId,
      to: { userIds: [job.userId] },
      type: "export_ready",
      title: "Contact export failed",
      href: "/dashboard/contacts",
      severity: "warning",
    });
  },
});
const downloadStatus = v.object({
  status: v.union(v.literal("pending"), v.literal("ready"), v.literal("failed")),
  count: v.number(), url: v.union(v.null(), v.string()), expiresAt: v.union(v.null(), v.number()),
});
export const status = query({
  args: { businessId, jobId },
  returns: downloadStatus,
  handler: async (ctx, a) => {
    const status = await findDownload(ctx, a);
    if (!status) fail("NOT_FOUND", "Export unavailable.");
    return status;
  },
});

export const download = query({
  args: { businessId, jobId: v.string() },
  returns: v.union(v.null(), downloadStatus),
  handler: findDownload,
});

async function findDownload(ctx: QueryCtx, a: { businessId: Id<"businesses">; jobId: string }) {
    const { user } = await requirePermission(
      ctx,
      a.businessId,
      "contacts.export",
    );
    const id = ctx.db.normalizeId("contactExports", a.jobId);
    const job = id ? await ctx.db.get(id) : null;
    if (
      !job ||
      job.businessId !== a.businessId ||
      job.userId !== user._id ||
      (job.expiresAt !== undefined && job.expiresAt <= Date.now())
    )
      return null;
    const url = job.file ? await ctx.storage.getUrl(job.file) : null;
    return {
      status: job.status,
      count: job.count ?? 0,
      url,
      expiresAt: job.expiresAt ?? null,
    };
}
