import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { action, internalMutation, internalQuery } from "../_generated/server";
import { requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { MINUTE } from "../lib/time";
import { requireThread } from "./lib";

const args = {
  businessId: v.id("businesses"),
  conversationId: v.id("conversations"),
};
const attachmentId = v.id("inboxAttachments");
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_UPLOAD_AGE = 30 * MINUTE;

function fileType(bytes: Uint8Array) {
  const startsWith = (...signature: number[]) =>
    signature.every((value, index) => bytes[index] === value);
  if (startsWith(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))
    return "image/png";
  if (
    startsWith(0x52, 0x49, 0x46, 0x46) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  )
    return "image/webp";
  if (startsWith(0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  return undefined;
}

export const authorize = internalQuery({
  args,
  returns: v.null(),
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.businessId, "inbox.manage");
    await requireThread(ctx, args.businessId, args.conversationId);
    return null;
  },
});

export const save = internalMutation({
  args: {
    ...args,
    storageId: v.id("_storage"),
    mimeType: v.string(),
    fileName: v.string(),
  },
  returns: attachmentId,
  handler: async (ctx, args) => {
    const { user } = await requirePermission(
      ctx,
      args.businessId,
      "inbox.manage",
    );
    await requireThread(ctx, args.businessId, args.conversationId);
    const expiresAt = Date.now() + MAX_UPLOAD_AGE;
    const attachmentId = await ctx.db.insert("inboxAttachments", {
      ...args,
      userId: user._id,
      expiresAt,
    });
    await ctx.scheduler.runAt(expiresAt, internal.inbox.media.expire, {
      attachmentId,
    });
    return attachmentId;
  },
});

export const expire = internalMutation({
  args: { attachmentId },
  returns: v.null(),
  handler: async (ctx, { attachmentId }) => {
    const upload = await ctx.db.get(attachmentId);
    if (upload) {
      await ctx.storage.delete(upload.storageId);
      await ctx.db.delete(upload._id);
    }
    return null;
  },
});

export const upload = action({
  args: { ...args, bytes: v.bytes(), fileName: v.string() },
  returns: attachmentId,
  handler: async (
    ctx,
    { bytes, fileName, ...thread },
  ): Promise<Id<"inboxAttachments">> => {
    await ctx.runQuery(internal.inbox.media.authorize, thread);
    if (!bytes.byteLength || bytes.byteLength > MAX_BYTES)
      fail("VALIDATION", "Choose an attachment up to 5 MB.");
    const mimeType = fileType(new Uint8Array(bytes));
    if (!mimeType)
      fail("VALIDATION", "Choose a JPEG, PNG, WebP or PDF attachment.");
    const storageId = await ctx.storage.store(
      new Blob([bytes], { type: mimeType }),
    );
    try {
      return await ctx.runMutation(internal.inbox.media.save, {
        ...thread,
        storageId,
        mimeType,
        fileName:
          fileName
            .trim()
            .replace(/[\u0000-\u001f/\\]/g, "_")
            .slice(0, 180) || "Attachment",
      });
    } catch (error) {
      await ctx.storage.delete(storageId);
      throw error;
    }
  },
});
