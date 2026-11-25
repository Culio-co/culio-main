import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { fail } from "../lib/errors";
import { HOUR, MINUTE } from "../lib/time";
import type { ChannelType } from "../schema/_shared";
import { requireContact } from "./contacts";
import { bumpStat } from "./events";
import { statsDimension } from "../lib/statsScope";

// Spec §5.5 and §3.2 "Conversation field ownership": the kernel creates conversations and owns
// the message-derived fields; Inbox (B) owns the workflow fields.

export const WHATSAPP_WINDOW_MS = 24 * HOUR;
export const DEFAULT_FOLLOW_UP_SLA_MINUTES = 60;
export const PREVIEW_LENGTH = 140;

type MessageDoc = Doc<"messages">;
type Defaulted = "attempts" | "createdAt";

/** A message row without system fields; `attempts` defaults to 0 and `createdAt` to now. */
export type MessageInput = Omit<MessageDoc, "_id" | "_creationTime" | Defaulted> & Partial<Pick<MessageDoc, Defaulted>>;

/** One conversation per (business, contact). Creates it (status open, unassigned) when missing. */
export async function getOrCreateConversation(ctx: MutationCtx, args: {
  businessId: Id<"businesses">; contactId: Id<"contacts">; channelType: ChannelType;
}): Promise<Id<"conversations">> {
  const contact = await requireContact(ctx, args.contactId, args.businessId);
  const existing = await ctx.db.query("conversations")
    .withIndex("by_business_contact", q => q.eq("businessId", args.businessId).eq("contactId", args.contactId))
    .first();
  if (existing) return existing._id;
  const now = Date.now();
  const id = await ctx.db.insert("conversations", {
    businessId: args.businessId, contactId: args.contactId, status: "open", assigneeUserId: null, branchId: contact.branchId,
    lastMessageAt: now, lastMessagePreview: "", lastMessageDirection: "internal", lastChannel: args.channelType,
    unreadCount: 0, needsReply: false, createdAt: now,
  });
  if (!contact.isSample) {
    const channel = "channel:" + args.channelType;
    const dims = [channel];
    if (contact.branchId) dims.push(statsDimension("all", { branchId: contact.branchId }), statsDimension(channel, { branchId: contact.branchId }));
    await bumpStat(ctx, { businessId: args.businessId, metric: "conversations_new", dims });
  }
  return id;
}

export function messagePreview(message: Pick<MessageInput, "body" | "kind" | "media">): string {
  const text = message.body.replace(/\s+/g, " ").trim();
  if (text) return text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH - 1)}…` : text;
  return message.media ? "Attachment" : "";
}

async function followUpSlaMinutes(ctx: MutationCtx, businessId: Id<"businesses">) {
  const settings = await ctx.db.query("businessSettings").withIndex("by_business", q => q.eq("businessId", businessId)).first();
  return settings?.messaging.followUpSlaMinutes ?? DEFAULT_FOLLOW_UP_SLA_MINUTES;
}

/**
 * Inserts a message and updates the conversation's message-derived fields: last*, unread,
 * WhatsApp window, needsReply, slaDueAt, first/last inbound, plus the documented automatic
 * status transitions (§7.2): inbound on waiting_on_customer/closed → open; agent outbound on
 * open → waiting_on_customer. Also stamps the contact's interaction and campaign fields.
 * Only messaging/* and inbox notes call this; it never contacts a provider.
 */
export async function appendMessage(ctx: MutationCtx, message: MessageInput, options?: { preservePreview?: boolean }): Promise<Id<"messages">> {
  const conversation = await ctx.db.get(message.conversationId);
  if (!conversation || conversation.businessId !== message.businessId || conversation.contactId !== message.contactId) {
    fail("NOT_FOUND", "This conversation no longer exists.");
  }
  const contact = await ctx.db.get(message.contactId);
  if (!contact || contact.businessId !== message.businessId) fail("NOT_FOUND", "This contact no longer exists.");
  if (message.direction !== "internal" && !message.channelType) fail("VALIDATION", "Customer messages need a channel.", { field: "channelType" });

  const now = message.createdAt ?? Date.now();
  const messageId = await ctx.db.insert("messages", { ...message, attempts: message.attempts ?? 0, createdAt: now });
  if (options?.preservePreview && message.direction === "internal" && message.kind === "system") return messageId;

  const patch: Partial<Doc<"conversations">> = {
    lastMessageAt: now, lastMessagePreview: messagePreview(message), lastMessageDirection: message.direction,
  };
  if (message.channelType) patch.lastChannel = message.channelType;
  const contactPatch: Partial<Doc<"contacts">> = {};

  if (message.direction === "inbound") {
    patch.unreadCount = conversation.unreadCount + 1;
    patch.lastInboundAt = now;
    if (conversation.firstInboundAt === undefined) patch.firstInboundAt = now;
    if (message.channelType === "whatsapp") patch.waWindowExpiresAt = now + WHATSAPP_WINDOW_MS;
    patch.needsReply = true;
    patch.slaNotifiedAt = undefined;
    patch.slaDueAt = now + (await followUpSlaMinutes(ctx, message.businessId)) * MINUTE;
    if (conversation.status === "waiting_on_customer" || conversation.status === "closed") patch.status = "open";
    contactPatch.lastInboundAt = now;
    contactPatch.lastInteractionAt = now;
  } else if (message.direction === "outbound") {
    patch.needsReply = false;
    patch.slaDueAt = undefined;
    patch.slaNotifiedAt = undefined;
    if (message.sourceType === "agent") {
      if (conversation.status === "open") patch.status = "waiting_on_customer";
      contactPatch.lastInteractionAt = now;
    }
    if (message.campaignId) {
      contactPatch.lastCampaignId = message.campaignId;
      contactPatch.lastCampaignAt = now;
    }
  }
  await ctx.db.patch(conversation._id, patch);
  if (Object.keys(contactPatch).length > 0) await ctx.db.patch(contact._id, { ...contactPatch, updatedAt: now });
  return messageId;
}
