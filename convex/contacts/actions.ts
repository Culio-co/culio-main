import { action, internalAction, type ActionCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { v, type Infer } from "convex/values";
import { businessId, filters, selection } from "./lib";
import { fail } from "../lib/errors";
// Quoting alone does not stop spreadsheets interpreting a phone or name as a formula.
function csvCell(value: string) {
  const safe = /^[\s]*[=+@\-]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}
const args = { businessId, selection };

export const countMatches = action({
  args: { businessId, filters },
  returns: v.number(),
  handler: async (ctx, args): Promise<number> => {
    let cursor: string | null = null;
    let count = 0;
    for (;;) {
      const page: { count: number; cursor: string; done: boolean } = await ctx.runQuery(internal.contacts.queries.countPage, { ...args, cursor });
      count += page.count;
      if (page.done) return count;
      cursor = page.cursor;
    }
  },
});
async function writeCsv(
  ctx: ActionCtx,
  args: {
    businessId: Id<"businesses">;
    selection: Infer<typeof selection>;
    jobId?: Id<"contactExports">;
  },
): Promise<{ url: string | null; expiresAt: number; count: number }> {
  let cursor: string | null = null,
    count = 0,
    bytes = 0;
  const chunks = [
    "First name,Last name,Phone,Email,Consent,Lifecycle,Source\r\n",
  ];
  const encoder = new TextEncoder();
  for (;;) {
    const page: {
      rows: Doc<"contacts">[];
      cursor: string | null;
      done: boolean;
    } = await ctx.runQuery(internal.contacts.exportData.readPage, {
      ...args,
      cursor,
      offset: count,
    });
    const chunk = page.rows
      .map(
        (c) =>
          [
            c.firstName ?? "",
            c.lastName ?? "",
            c.phone,
            c.email ?? "",
            c.consent.status,
            c.lifecycleStage,
            c.source,
          ]
            .map(csvCell)
            .join(",") + "\r\n",
      )
      .join("");
    bytes += encoder.encode(chunk).length;
    if (bytes > 15 * 1024 * 1024)
      fail("VALIDATION", "Narrow the export to under 15 MB.");
    chunks.push(chunk);
    count += page.rows.length;
    cursor = page.cursor;
    if (page.done) break;
  }
  const file = await ctx.storage.store(
    new Blob(chunks, { type: "text/csv;charset=utf-8" }),
  );
  try {
    return await ctx.runMutation(internal.contacts.exportData.publish, {
      businessId: args.businessId,
      file,
      count,
      jobId: args.jobId,
    });
  } catch (error) {
    await ctx.storage.delete(file);
    throw error;
  }
}
const exportContacts = action({
  args,
  returns: v.object({
    url: v.union(v.null(), v.string()),
    expiresAt: v.number(),
    count: v.number(),
  }),
  handler: writeCsv,
});
export { exportContacts as export };
export const queuedExport = internalAction({
  args: { ...args, jobId: v.id("contactExports") },
  handler: async (ctx, a) => {
    try {
      await writeCsv(ctx, a);
    } catch (error) {
      await ctx.runMutation(internal.contacts.exportData.failed, {
        jobId: a.jobId,
      });
      throw error;
    }
  },
});
