import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { mutation, query, type QueryCtx } from "../_generated/server";
import { audit, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { normalizePhone } from "../lib/phone";
import { requireFeature, requireWithinLimit } from "../plans/lib";

const scope = { businessId: v.id("businesses") };
const hours = v.array(v.object({ day: v.number(), open: v.string(), close: v.string(), closed: v.boolean() }));
export const clock = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function verifyBranches(ctx: QueryCtx, businessId: Id<"businesses">, ids: Id<"branches">[]) {
  if (ids.length > 100) fail("VALIDATION", "Select up to 100 branches.");
  for (const branch of await Promise.all([...new Set(ids)].map(id => ctx.db.get(id)))) {
    if (!branch || branch.businessId !== businessId || branch.archivedAt !== undefined)
      fail("VALIDATION", "Choose active branches from this workspace.");
  }
}

export const list = query({
  args: scope,
  handler: async (ctx, { businessId }) => {
    await requirePermission(ctx, businessId, "settings.manage");
    const [branches, members, channels] = await Promise.all([
      ctx.db.query("branches").withIndex("by_business", q => q.eq("businessId", businessId)).collect(),
      ctx.db.query("businessMembers").withIndex("by_business", q => q.eq("businessId", businessId).eq("status", "active")).collect(),
      ctx.db.query("channels").withIndex("by_business_type", q => q.eq("businessId", businessId)).collect(),
    ]);
    return {
      branches: branches.filter(branch => branch.archivedAt === undefined),
      members: members.map(({ _id, name, email, branchIds }) => ({ _id, name, email, branchIds })),
      channels: channels.filter(channel => channel.status === "connected").map(({ _id, displayName, type, branchId }) =>
        ({ _id, displayName, type, branchId })),
    };
  },
});

export const save = mutation({
  args: {
    ...scope, branchId: v.optional(v.id("branches")), name: v.string(), address: v.string(), phone: v.string(), openingHours: hours,
    defaultWhatsappChannelId: v.optional(v.id("channels")), defaultSmsChannelId: v.optional(v.id("channels")),
    memberIds: v.array(v.id("businessMembers")),
  },
  handler: async (ctx, args) => {
    const { businessId, memberIds, openingHours, defaultWhatsappChannelId, defaultSmsChannelId } = args;
    const { user, business } = await requirePermission(ctx, businessId, "settings.manage");
    const name = args.name.trim();
    const address = args.address.trim();
    if (!name || name.length > 100 || address.length > 250) fail("VALIDATION", "Enter a branch name and an address of up to 250 characters.");
    const phone = args.phone.trim() ? normalizePhone(args.phone, business.country)?.phone : undefined;
    if (!phone && args.phone.trim()) fail("VALIDATION", "Enter a valid branch phone number.");
    if (openingHours.length > 7 || new Set(openingHours.map(day => day.day)).size !== openingHours.length ||
      openingHours.some(day => !Number.isInteger(day.day) || day.day < 0 || day.day > 6 ||
        (!day.closed && (!clock.test(day.open) || !clock.test(day.close) || day.open === day.close))))
      fail("VALIDATION", "Enter one valid opening period per day.");
    const id = args.branchId;
    if (id) await verifyBranches(ctx, businessId, [id]);
    else {
      const existing = await ctx.db.query("branches").withIndex("by_business", q => q.eq("businessId", businessId)).collect();
      const count = existing.filter(branch => branch.archivedAt === undefined).length;
      if (count) await requireFeature(ctx, business, "multi_branch");
      await requireWithinLimit(ctx, business, "branches", count + 1);
    }
    for (const [type, channelId] of [["whatsapp", defaultWhatsappChannelId], ["sms", defaultSmsChannelId]] as const) {
      if (!channelId) continue;
      const channel = await ctx.db.get(channelId);
      if (!channel || channel.businessId !== businessId || channel.type !== type || channel.status !== "connected" ||
        (channel.branchId !== undefined && channel.branchId !== id)) fail("VALIDATION", "Choose connected senders available to this branch.");
    }
    const members = await ctx.db.query("businessMembers").withIndex("by_business", q => q.eq("businessId", businessId).eq("status", "active")).collect();
    const assigned = new Set(memberIds);
    if ([...assigned].some(memberId => !members.some(member => member._id === memberId))) fail("VALIDATION", "Choose active workspace members.");
    const fields = { name, address: address || undefined, phone, openingHours, defaultWhatsappChannelId, defaultSmsChannelId };
    const branchId = id ?? await ctx.db.insert("branches", { ...fields, businessId, isDefault: false, createdAt: Date.now() });
    if (id) await ctx.db.patch(id, fields);
    for (const member of members) {
      const included = member.branchIds.includes(branchId);
      if (assigned.has(member._id) === included) continue;
      await ctx.db.patch(member._id, { branchIds: included ? member.branchIds.filter(branch => branch !== branchId) : [...member.branchIds, branchId] });
    }
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: id ? "branch.updated" : "branch.created",
      entityType: "branch", entityId: branchId, summary: id ? "Branch settings updated." : "Branch created.",
    });
    return branchId;
  },
});

export const archive = mutation({
  args: { ...scope, branchId: v.id("branches") },
  handler: async (ctx, { businessId, branchId }) => {
    const { user } = await requirePermission(ctx, businessId, "settings.manage");
    const branch = await ctx.db.get(branchId);
    if (!branch || branch.businessId !== businessId || branch.archivedAt !== undefined)
      fail("NOT_FOUND", "Branch not found.");
    if (branch.isDefault) fail("VALIDATION", "The main branch cannot be archived.");
    await ctx.db.patch(branchId, { archivedAt: Date.now() });
    const members = await ctx.db.query("businessMembers").withIndex("by_business", q => q.eq("businessId", businessId).eq("status", "active")).collect();
    for (const member of members.filter(row => row.branchIds.includes(branchId)))
      await ctx.db.patch(member._id, { branchIds: member.branchIds.filter(id => id !== branchId) });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "branch.archived",
      entityType: "branch", entityId: branchId, summary: "Branch archived.",
    });
  },
});
