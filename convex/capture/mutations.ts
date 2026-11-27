import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, type MutationCtx } from "../_generated/server";
import { audit, findActiveMember, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { isDemoProvider } from "../messaging/providers";
import { requireFeature } from "../plans/lib";
import { lit } from "../schema/_shared";
import { newLinkIdentifiers, OPENING_MESSAGE_LIMIT } from "./lib";

// Spec §7.9 `[channels.manage]`. Feature `qr_capture` (Growth+); demo channels are always allowed.

const kind = lit("qr", "whatsapp_link", "website_widget", "instagram", "google_business", "ad");
const editable = {
  name: v.string(), openingMessage: v.string(), useCase: v.optional(v.string()), tagIds: v.optional(v.array(v.id("tags"))),
  assigneeUserId: v.optional(v.union(v.string(), v.null())), branchId: v.optional(v.union(v.id("branches"), v.null())),
};

async function checkFields(ctx: MutationCtx, businessId: Id<"businesses">, args: {
  name: string; openingMessage: string; tagIds?: Id<"tags">[]; assigneeUserId?: string | null; branchId?: Id<"branches"> | null;
}) {
  const name = args.name.trim();
  if (!name || name.length > 80) fail("VALIDATION", "Give the link a name of up to 80 characters.", { field: "name" });
  const openingMessage = args.openingMessage.trim();
  if (!openingMessage || openingMessage.length > OPENING_MESSAGE_LIMIT) {
    fail("VALIDATION", `Write an opening message of up to ${OPENING_MESSAGE_LIMIT} characters.`, { field: "openingMessage" });
  }
  for (const tagId of args.tagIds ?? []) {
    const tag = await ctx.db.get(tagId);
    if (!tag || tag.businessId !== businessId) fail("NOT_FOUND", "One of the tags no longer exists.");
  }
  if (args.assigneeUserId && !(await findActiveMember(ctx, businessId, args.assigneeUserId))) {
    fail("VALIDATION", "Choose an active team member.", { field: "assigneeUserId" });
  }
  if (args.branchId) {
    const branch = await ctx.db.get(args.branchId);
    if (!branch || branch.businessId !== businessId || branch.archivedAt !== undefined) fail("VALIDATION", "Choose an active branch.", { field: "branchId" });
  }
  return { name, openingMessage };
}

/** Demo channels are always allowed; live channels need `qr_capture` and `live_channels` (so trials stay demo-only). */
async function requireCaptureAllowed(ctx: MutationCtx, business: Doc<"businesses">, channel: Doc<"channels">) {
  if (isDemoProvider(channel.provider)) return;
  await requireFeature(ctx, business, "qr_capture");
  await requireFeature(ctx, business, "live_channels");
}

async function requireLink(ctx: MutationCtx, businessId: Id<"businesses">, linkId: Id<"captureLinks">) {
  const link = await ctx.db.get(linkId);
  if (!link || link.businessId !== businessId) fail("NOT_FOUND", "This link no longer exists.");
  return link;
}

export const create = mutation({
  args: { businessId: v.id("businesses"), kind, channelId: v.id("channels"), ...editable },
  returns: v.object({ linkId: v.id("captureLinks"), code: v.string(), refToken: v.string() }),
  handler: async (ctx, args) => {
    const { user, business } = await requirePermission(ctx, args.businessId, "channels.manage");
    const channel = await ctx.db.get(args.channelId);
    if (!channel || channel.businessId !== args.businessId) fail("NOT_FOUND", "This channel no longer exists.");
    if (channel.status !== "connected") fail("CHANNEL_NOT_READY", "Connect this channel before creating links for it.");
    await requireCaptureAllowed(ctx, business, channel);
    const { name, openingMessage } = await checkFields(ctx, args.businessId, args);
    const { code, refToken } = await newLinkIdentifiers(ctx, args.businessId);
    const linkId = await ctx.db.insert("captureLinks", {
      businessId: args.businessId, kind: args.kind, name, code, refToken, channelId: channel._id, destination: channel.type,
      openingMessage, useCase: args.useCase, tagIds: args.tagIds ?? [], assigneeUserId: args.assigneeUserId ?? null,
      branchId: args.branchId ?? undefined, createdBy: user._id, createdAt: Date.now(),
    });
    return { linkId, code, refToken };
  },
});

/** Name, message, tags, assignee and branch can change; the code and ref marker never do (printed QR codes keep working). */
export const update = mutation({
  args: { businessId: v.id("businesses"), linkId: v.id("captureLinks"), ...editable },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.businessId, "channels.manage");
    const link = await requireLink(ctx, args.businessId, args.linkId);
    if (link.archivedAt !== undefined) fail("CONFLICT", "Archived links can't be edited.");
    const { name, openingMessage } = await checkFields(ctx, args.businessId, args);
    await ctx.db.patch(link._id, {
      name, openingMessage, useCase: args.useCase, tagIds: args.tagIds ?? link.tagIds,
      assigneeUserId: args.assigneeUserId === undefined ? link.assigneeUserId : args.assigneeUserId,
      branchId: args.branchId === undefined ? link.branchId : args.branchId ?? undefined,
    });
    return null;
  },
});

/** Archived links stop redirecting (404) and stop attributing new messages. */
export const archive = mutation({
  args: { businessId: v.id("businesses"), linkId: v.id("captureLinks") },
  returns: v.null(),
  handler: async (ctx, { businessId, linkId }) => {
    const { user } = await requirePermission(ctx, businessId, "channels.manage");
    const link = await requireLink(ctx, businessId, linkId);
    await ctx.db.patch(linkId, { archivedAt: Date.now() });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "capture_link.archived", entityType: "captureLink", entityId: linkId, summary: `Archived “${link.name}”.` });
    return null;
  },
});
