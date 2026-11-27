import { v } from "convex/values";
import { docValidator } from "convex/server";
import type { Id } from "../_generated/dataModel";
import { mutation, query, type QueryCtx } from "../_generated/server";
import { audit, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { MAX_BODY_LENGTH } from "../messaging/lib";
import { requireFeature } from "../plans/lib";
import { messagingTables } from "../schema/messaging";

const scope = { businessId: v.id("businesses") };
const reply = { replyId: v.id("savedReplies") };
const fields = { title: v.string(), body: v.string(), shortcut: v.optional(v.string()) };
const maxReplies = 200;

async function authorize(ctx: QueryCtx, businessId: Id<"businesses">) {
  const { business, user } = await requirePermission(ctx, businessId, "inbox.manage");
  await requireFeature(ctx, business, "saved_replies");
  return user;
}

function forBusiness(ctx: QueryCtx, businessId: Id<"businesses">) {
  return ctx.db.query("savedReplies").withIndex("by_business", q => q.eq("businessId", businessId));
}

async function existing(ctx: QueryCtx, businessId: Id<"businesses">, id: Id<"savedReplies">) {
  const record = await ctx.db.get(id);
  if (!record || record.businessId !== businessId) fail("NOT_FOUND", "This saved reply is unavailable.");
  return record;
}

async function prepare(ctx: QueryCtx, businessId: Id<"businesses">, input: {
  title: string; body: string; shortcut?: string;
}, replyId?: Id<"savedReplies">) {
  const title = input.title.trim();
  const body = input.body.trim();
  const shortcut = input.shortcut?.trim().toLowerCase().replace(/^\//, "") || undefined;
  if (!title || title.length > 80 || !body || body.length > MAX_BODY_LENGTH)
    fail("VALIDATION", "Enter a title up to 80 characters and a reply up to 4,096 characters.");
  if (shortcut && !/^[a-z0-9_-]{1,32}$/.test(shortcut))
    fail("VALIDATION", "Use up to 32 letters, numbers, hyphens or underscores for the shortcut.");
  const rows = await forBusiness(ctx, businessId).take(maxReplies + 1);
  if (!replyId && rows.length >= maxReplies) fail("VALIDATION", "This workspace can store up to 200 saved replies.");
  if (shortcut && rows.some(row => row._id !== replyId && row.shortcut === shortcut))
    fail("CONFLICT", "That shortcut is already in use.");
  return { title, body, shortcut };
}

export const list = query({
  args: scope,
  returns: v.array(docValidator("savedReplies", messagingTables.savedReplies)),
  handler: async (ctx, { businessId }) => {
    await authorize(ctx, businessId);
    return forBusiness(ctx, businessId).order("desc").take(maxReplies);
  },
});

export const create = mutation({
  args: { ...scope, ...fields },
  returns: v.id("savedReplies"),
  handler: async (ctx, { businessId, ...input }) => {
    const user = await authorize(ctx, businessId);
    const fields = await prepare(ctx, businessId, input);
    return ctx.db.insert("savedReplies", { ...fields, businessId, createdBy: user._id, createdAt: Date.now() });
  },
});

export const update = mutation({
  args: { ...scope, ...reply, ...fields },
  returns: v.null(),
  handler: async (ctx, { businessId, replyId, ...input }) => {
    await authorize(ctx, businessId);
    await existing(ctx, businessId, replyId);
    await ctx.db.patch(replyId, await prepare(ctx, businessId, input, replyId));
    return null;
  },
});

export const remove = mutation({
  args: { ...scope, ...reply },
  returns: v.null(),
  handler: async (ctx, { businessId, replyId }) => {
    const user = await authorize(ctx, businessId);
    const row = await existing(ctx, businessId, replyId);
    await ctx.db.delete(replyId);
    await audit(ctx, {
      businessId, actorType: "user", actorUserId: user._id,
      action: "saved_reply.deleted", entityType: "saved_reply", entityId: replyId,
      summary: `Deleted the saved reply “${row.title}”.`,
    });
    return null;
  },
});