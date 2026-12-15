import { v } from "convex/values";
import { components, internal } from "../_generated/api";
import { action, internalMutation, internalQuery, mutation, query } from "../_generated/server";
import { audit, requireMember } from "../core/tenancy";
import { fail } from "../lib/errors";

const scope = { businessId: v.id("businesses") };
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

/** The signed-in person's own details. Every member can read and edit their own profile. */
export const get = query({
  args: scope,
  handler: async (ctx, { businessId }) => {
    const { user, member, business } = await requireMember(ctx, businessId);
    return { name: user.name, email: user.email, image: user.image ?? null, role: member.role, businessName: business.name };
  },
});

export const update = mutation({
  args: { ...scope, name: v.string() },
  handler: async (ctx, { businessId, name: input }) => {
    const { user } = await requireMember(ctx, businessId, { allowLocked: true });
    const name = input.trim().replace(/\s+/g, " ");
    if (!name || name.length > 80) fail("VALIDATION", "Enter your name, up to 80 characters.");
    if (name === user.name) return null;

    await ctx.runMutation(components.betterAuth.adapter.updateOne, {
      input: { model: "user", where: [{ field: "_id", value: user._id }], update: { name, updatedAt: Date.now() } },
    });
    // Member rows keep a copy of the name for team lists and the account menu.
    const rows = await ctx.db.query("businessMembers").withIndex("by_user", q => q.eq("userId", user._id).eq("status", "active")).collect();
    await Promise.all(rows.map(row => ctx.db.patch(row._id, { name })));

    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "account.profile_updated",
      entityType: "account", summary: "Updated their profile name." });
    return null;
  },
});

export const checkPhotoAccess = internalQuery({
  args: scope,
  handler: async (ctx, { businessId }) => { await requireMember(ctx, businessId, { allowLocked: true }); },
});

export const commitPhoto = internalMutation({
  args: { ...scope, storageId: v.optional(v.id("_storage")) },
  handler: async (ctx, { businessId, storageId }) => {
    const { user } = await requireMember(ctx, businessId, { allowLocked: true });
    const image = storageId ? await ctx.storage.getUrl(storageId) : null;
    if (storageId && !image) fail("VALIDATION", "That photo could not be saved. Try again.");

    await ctx.runMutation(components.betterAuth.adapter.updateOne, {
      input: { model: "user", where: [{ field: "_id", value: user._id }], update: { image, updatedAt: Date.now() } },
    });
    const previous = await ctx.db.query("profilePhotos").withIndex("by_user", q => q.eq("userId", user._id)).unique();
    if (previous) {
      await ctx.storage.delete(previous.storageId);
      await ctx.db.delete(previous._id);
    }
    if (storageId) await ctx.db.insert("profilePhotos", { userId: user._id, storageId, updatedAt: Date.now() });

    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "account.photo_updated",
      entityType: "account", summary: storageId ? "Uploaded a profile photo." : "Removed their profile photo." });
  },
});

export const setPhoto = action({
  args: { ...scope, bytes: v.optional(v.bytes()) },
  handler: async (ctx, { businessId, bytes }): Promise<null> => {
    await ctx.runQuery(internal.workspace.profile.checkPhotoAccess, { businessId });
    if (!bytes) {
      await ctx.runMutation(internal.workspace.profile.commitPhoto, { businessId });
      return null;
    }
    const data = new Uint8Array(bytes);
    if (!data.length || data.length > MAX_PHOTO_BYTES) fail("VALIDATION", "Choose a photo up to 2 MB.");
    const header = new TextDecoder().decode(data.slice(0, 12));
    const type = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => data[index] === byte) ? "image/png" :
      data[0] === 255 && data[1] === 216 && data[2] === 255 ? "image/jpeg" :
        header.startsWith("RIFF") && header.endsWith("WEBP") ? "image/webp" : null;
    if (!type) fail("VALIDATION", "Choose a PNG, JPEG, or WebP photo.");
    const storageId = await ctx.storage.store(new Blob([bytes], { type }));
    try { await ctx.runMutation(internal.workspace.profile.commitPhoto, { businessId, storageId }); }
    catch (error) { await ctx.storage.delete(storageId); throw error; }
    return null;
  },
});
