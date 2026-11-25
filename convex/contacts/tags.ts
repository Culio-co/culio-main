import { v } from "convex/values";
import { mutation, internalMutation } from "../_generated/server";
import { internal } from "../_generated/api";
import { requirePermission } from "../core/tenancy";
import { setTags } from "../core/contacts";
import { fail } from "../lib/errors";
import { businessId, requireTag } from "./lib";
const tagId = v.id("tags");
function details(name: string, color: string) {
  if (!name.trim() || name.trim().length > 64 || !/^#[a-f\d]{6}$/i.test(color))
    fail("VALIDATION", "Enter a tag name and six-digit hex color.");
  return { name: name.trim(), color };
}
export const create = mutation({
  args: { businessId, name: v.string(), color: v.string() },
  returns: tagId,
  handler: async (ctx, a) => {
    await requirePermission(ctx, a.businessId, "contacts.edit");
    const d = details(a.name, a.color);
    if (
      await ctx.db
        .query("tags")
        .withIndex("by_business_name", (q) =>
          q.eq("businessId", a.businessId).eq("name", d.name),
        )
        .first()
    )
      fail("CONFLICT", "Tag already exists.");
    return ctx.db.insert("tags", {
      businessId: a.businessId,
      ...d,
      contactCount: 0,
      createdAt: Date.now(),
    });
  },
});
export const update = mutation({
  args: { businessId, tagId, name: v.string(), color: v.string() },
  returns: v.null(),
  handler: async (ctx, a) => {
    await requirePermission(ctx, a.businessId, "contacts.edit");
    await requireTag(ctx, a.businessId, a.tagId);
    const d = details(a.name, a.color);
    const other = await ctx.db
      .query("tags")
      .withIndex("by_business_name", (q) =>
        q.eq("businessId", a.businessId).eq("name", d.name),
      )
      .first();
    if (other && other._id !== a.tagId) fail("CONFLICT", "Tag already exists.");
    await ctx.db.patch(a.tagId, d);
    return null;
  },
});
export const remove = mutation({
  args: { businessId, tagId },
  returns: v.null(),
  handler: async (ctx, a) => {
    await requirePermission(ctx, a.businessId, "contacts.edit");
    await requireTag(ctx, a.businessId, a.tagId);
    await ctx.scheduler.runAfter(0, internal.contacts.tags.cleanup, a);
    return null;
  },
});
export const cleanup = internalMutation({
  args: { businessId, tagId },
  handler: async (ctx, a) => {
    const tag = await ctx.db.get(a.tagId);
    if (!tag || tag.businessId !== a.businessId) return;
    const links = await ctx.db
      .query("contactTags")
      .withIndex("by_tag", (q) => q.eq("tagId", a.tagId))
      .take(200);
    if (!links.length) {
      await ctx.db.delete(tag._id);
      return;
    }
    await setTags(ctx, {
      businessId: a.businessId,
      contactIds: links.map((l) => l.contactId),
      remove: [a.tagId],
      actor: { type: "system" },
    });
    await ctx.scheduler.runAfter(0, internal.contacts.tags.cleanup, a);
  },
});
