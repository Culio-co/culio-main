import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { ChannelType } from "../schema/_shared";
import { DEMO_PROVIDER } from "../messaging/providers/demo";

// Spec §5.7, §7.9. Channel helpers used by the messaging engine and by bootstrap (B0.4).

export const DEMO_CHANNELS: Record<ChannelType, { displayName: string; capabilities: Doc<"channels">["capabilities"] }> = {
  whatsapp: { displayName: "Culio Demo", capabilities: { twoWay: true, media: true, templates: true } },
  sms: { displayName: "CULIO", capabilities: { twoWay: true, media: false, templates: false } },
};

async function channelsOfType(ctx: QueryCtx | MutationCtx, businessId: Id<"businesses">, type: ChannelType) {
  return ctx.db.query("channels").withIndex("by_business_type", q => q.eq("businessId", businessId).eq("type", type)).take(50);
}

/**
 * Creates the connected demo WhatsApp ("Culio Demo") and SMS ("CULIO") channels when missing.
 * Idempotent; a demo channel is the default only when the business has no other channel of that type.
 */
export async function ensureDemoChannels(ctx: MutationCtx, businessId: Id<"businesses">): Promise<Record<ChannelType, Id<"channels">>> {
  const result = {} as Record<ChannelType, Id<"channels">>;
  const now = Date.now();
  for (const type of ["whatsapp", "sms"] as const) {
    const existing = await channelsOfType(ctx, businessId, type);
    const demo = existing.find(channel => channel.provider === DEMO_PROVIDER);
    if (demo) {
      if (demo.status !== "connected") await ctx.db.patch(demo._id, { status: "connected", updatedAt: now });
      result[type] = demo._id;
      continue;
    }
    result[type] = await ctx.db.insert("channels", {
      businessId, type, provider: DEMO_PROVIDER, status: "connected", setupStep: 0,
      displayName: DEMO_CHANNELS[type].displayName, capabilities: DEMO_CHANNELS[type].capabilities,
      isDefault: !existing.some(channel => channel.isDefault), createdAt: now, updatedAt: now,
    });
  }
  return result;
}

/** The connected channel used to send on `type`: the default one when connected, else the first connected. */
export async function findSendChannel(ctx: QueryCtx | MutationCtx, businessId: Id<"businesses">, type: ChannelType): Promise<Doc<"channels"> | null> {
  const connected = (await channelsOfType(ctx, businessId, type)).filter(channel => channel.status === "connected");
  return connected.find(channel => channel.isDefault) ?? connected[0] ?? null;
}

/**
 * The branch's own sender for `type` (REQ-B-8): its default WhatsApp or SMS channel when the branch
 * is active and that channel belongs to the business and is connected. Otherwise null, and callers
 * fall back to the workspace default.
 */
export async function findBranchChannel(ctx: QueryCtx | MutationCtx, businessId: Id<"businesses">, type: ChannelType, branchId: Id<"branches">): Promise<Doc<"channels"> | null> {
  const branch = await ctx.db.get(branchId);
  if (!branch || branch.businessId !== businessId || branch.archivedAt !== undefined) return null;
  const channelId = type === "whatsapp" ? branch.defaultWhatsappChannelId : branch.defaultSmsChannelId;
  const channel = channelId ? await ctx.db.get(channelId) : null;
  return channel && channel.businessId === businessId && channel.type === type && channel.status === "connected" ? channel : null;
}

/** The business's connected demo channel of `type`, or null. */
export async function findDemoChannel(ctx: QueryCtx | MutationCtx, businessId: Id<"businesses">, type: ChannelType): Promise<Doc<"channels"> | null> {
  return (await channelsOfType(ctx, businessId, type)).find(channel => channel.provider === DEMO_PROVIDER && channel.status === "connected") ?? null;
}
