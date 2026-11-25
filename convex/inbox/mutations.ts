import { v } from "convex/values";
import { api, internal } from "../_generated/api";
import {
  internalMutation,
  mutation,
  type MutationCtx,
} from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { pauseRunsOnAgentReply } from "../automations/lib";
import { findSendChannel } from "../channels/lib";
import { requireContact } from "../core/contacts";
import { getOrCreateConversation } from "../core/conversations";
import { recordEvent } from "../core/events";
import { requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { DAY } from "../lib/time";
import { enqueueMessage, MAX_BODY_LENGTH } from "../messaging/lib";
import { isDemoProvider } from "../messaging/providers";
import { channelType, lit } from "../schema/_shared";
import type { FailureReason } from "../schema/_shared";
import { scheduleConversationFollowUp } from "../tasks/lib";
import {
  appendInternal,
  assignConversation,
  recordConversion,
  requireThread,
  setConversationStatus,
} from "./lib";

const businessId = v.id("businesses");
const thread = { businessId, conversationId: v.id("conversations") };
const status = lit(
  "open",
  "waiting_on_customer",
  "converted",
  "closed",
  "spam",
);
const sendResult = v.object({
  messageId: v.id("messages"),
  channel: channelType,
  deferredUntil: v.optional(v.number()),
});

const sendErrors: Record<FailureReason, string> = {
  invalid_number: "This contact has an invalid phone number.",
  opted_out: "This contact opted out of this channel.",
  no_consent: "This contact does not have consent to receive this message.",
  whatsapp_unavailable: "This contact is unavailable on WhatsApp.",
  template_not_approved: "Choose an approved template.",
  window_closed:
    "The WhatsApp reply window has closed. Send an approved template.",
  insufficient_credits: "Your workspace needs more SMS credits.",
  plan_limit: "Your plan does not include live sends.",
  channel_disconnected: "Connect this channel before sending.",
  contact_deleted: "This contact is no longer available.",
  cancelled: "This message was cancelled.",
  provider_error: "The provider could not send the message.",
};

async function editableThread(
  ctx: MutationCtx,
  args: { businessId: Id<"businesses">; conversationId: Id<"conversations"> },
) {
  const { user } = await requirePermission(
    ctx,
    args.businessId,
    "inbox.manage",
  );
  return {
    ...(await requireThread(ctx, args.businessId, args.conversationId)),
    actor: { type: "user" as const, userId: user._id },
  };
}

export const startConversation = mutation({
  args: {
    businessId,
    contactId: v.id("contacts"),
    channel: v.optional(channelType),
  },
  returns: thread.conversationId,
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.businessId, "inbox.manage");
    const contact = await requireContact(ctx, args.contactId, args.businessId);
    let channel = args.channel;
    if (!channel) {
      const whatsapp =
        contact.whatsapp !== "no" &&
        (await findSendChannel(ctx, args.businessId, "whatsapp"));
      channel = whatsapp ? "whatsapp" : "sms";
    }
    return getOrCreateConversation(ctx, {
      businessId: args.businessId,
      contactId: contact._id,
      channelType: channel,
    });
  },
});

export const sendMessage = mutation({
  args: {
    ...thread,
    channel: v.optional(channelType),
    body: v.optional(v.string()),
    templateId: v.optional(v.id("templates")),
    templateVars: v.optional(v.record(v.string(), v.string())),
    attachmentId: v.optional(v.id("inboxAttachments")),
    requestId: v.optional(v.string()),
  },
  returns: sendResult,
  handler: async (ctx, args) => {
    const { conversation, contact, actor } = await editableThread(ctx, args);
    if (args.requestId !== undefined) {
      if (!/^[A-Za-z0-9_-]{8,96}$/.test(args.requestId))
        fail("VALIDATION", "Invalid send request identifier.");
      const earlier = await ctx.db
        .query("inboxSendRequests")
        .withIndex("by_request", (q) =>
          q
            .eq("businessId", args.businessId)
            .eq("userId", actor.userId)
            .eq("requestId", args.requestId!),
        )
        .unique();
      if (earlier) {
        if (earlier.conversationId !== conversation._id)
          fail(
            "CONFLICT",
            "This send request belongs to another conversation.",
          );
        return {
          messageId: earlier.messageId,
          channel: earlier.channel,
          deferredUntil: earlier.deferredUntil,
        };
      }
    }
    if (conversation.status === "spam")
      fail("CONFLICT", "Reopen this conversation before sending.");
    if (args.body && args.templateId)
      fail("VALIDATION", "Send free text or an approved template.", {
        field: "body",
      });
    if (args.templateId && args.attachmentId)
      fail("VALIDATION", "Send the attachment separately from the template.");
    if (args.templateVars && Object.keys(args.templateVars).length > 40)
      fail("VALIDATION", "Use up to 40 template variables.");
    const upload = args.attachmentId
      ? await ctx.db.get(args.attachmentId)
      : null;
    if (
      args.attachmentId &&
      (!upload ||
        upload.businessId !== args.businessId ||
        upload.conversationId !== conversation._id ||
        upload.userId !== actor.userId ||
        upload.expiresAt <= Date.now())
    )
      fail("NOT_FOUND", "This attachment is unavailable. Upload it again.");

    const queued = await enqueueMessage(ctx, {
      businessId: args.businessId,
      contactId: contact._id,
      channel: args.channel ?? conversation.lastChannel,
      body: args.body,
      templateId: args.templateId,
      templateVars: args.templateVars,
      media: upload
        ? {
            storageId: upload.storageId,
            mimeType: upload.mimeType,
            fileName: upload.fileName,
          }
        : undefined,
      purpose: "service",
      source: { type: "agent", userId: actor.userId },
    });
    if (!queued.ok)
      fail("SEND_BLOCKED", sendErrors[queued.reason], {
        reason: queued.reason,
      });
    if (upload) await ctx.db.delete(upload._id);
    const at = Date.now();
    if (
      conversation.firstInboundAt !== undefined &&
      conversation.firstResponseAt === undefined
    ) {
      await ctx.db.patch(conversation._id, { firstResponseAt: at });
      await recordEvent(ctx, {
        businessId: args.businessId,
        type: "conversation.first_response",
        at,
        summary: "An agent replied to the conversation.",
        showInFeed: false,
        contactId: contact._id,
        conversationId: conversation._id,
        messageId: queued.messageId,
        actorUserId: actor.userId,
        channel: queued.channelType,
        value: Math.max(0, at - conversation.firstInboundAt),
        metadata: { assigneeUserId: conversation.assigneeUserId ?? undefined },
      });
    }
    await pauseRunsOnAgentReply(ctx, conversation._id);
    const result = {
      messageId: queued.messageId,
      channel: queued.channelType,
      deferredUntil: queued.deferredUntil,
    };
    if (args.requestId) {
      const id = await ctx.db.insert("inboxSendRequests", {
        ...result,
        businessId: args.businessId,
        conversationId: conversation._id,
        userId: actor.userId,
        requestId: args.requestId,
      });
      await ctx.scheduler.runAfter(
        DAY,
        internal.inbox.mutations.expireSendRequest,
        { id },
      );
    }
    return result;
  },
});

export const expireSendRequest = internalMutation({
  args: { id: v.id("inboxSendRequests") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    if (await ctx.db.get(id)) await ctx.db.delete(id);
    return null;
  },
});

export const addNote = mutation({
  args: { ...thread, body: v.string() },
  returns: v.id("messages"),
  handler: async (ctx, args) => {
    const { conversation, actor } = await editableThread(ctx, args);
    const body = args.body.trim();
    if (!body || body.length > MAX_BODY_LENGTH)
      fail("VALIDATION", "Enter an internal note of up to 4,096 characters.");
    return appendInternal(ctx, conversation, body, actor, "note");
  },
});

export const markRead = mutation({
  args: { ...thread, lastSeenMessageId: v.optional(v.id("messages")) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { conversation } = await editableThread(ctx, args);
    if (!conversation.unreadCount) return null;
    if (args.lastSeenMessageId) {
      const seen = await ctx.db.get(args.lastSeenMessageId);
      if (
        !seen ||
        seen.businessId !== args.businessId ||
        seen.conversationId !== conversation._id
      )
        fail("NOT_FOUND", "This message is unavailable.");
      const latest = await ctx.db
        .query("messages")
        .withIndex("by_conversation", (q) =>
          q
            .eq("conversationId", conversation._id)
            .gte("createdAt", seen.createdAt),
        )
        .filter((q) =>
          q.and(
            q.eq(q.field("direction"), "inbound"),
            q.eq(q.field("businessId"), args.businessId),
          ),
        )
        .order("desc")
        .first();
      if (
        latest &&
        latest._id !== seen._id &&
        (latest.createdAt > seen.createdAt ||
          latest._creationTime >= seen._creationTime)
      )
        return null;
    }
    await ctx.db.patch(conversation._id, { unreadCount: 0 });
    return null;
  },
});

export const simulateInbound = mutation({
  args: { ...thread, body: v.string(), channel: v.optional(channelType) },
  returns: v.id("messages"),
  handler: async (ctx, args) => {
    const { conversation, contact } = await editableThread(ctx, args);
    const channels = await ctx.db
      .query("channels")
      .withIndex("by_business_type", (q) => q.eq("businessId", args.businessId))
      .collect();
    if (
      !contact.isSample && channels.some(
        (channel) =>
          channel.status === "connected" && !isDemoProvider(channel.provider),
      )
    )
      fail("CONFLICT", "Demo replies are available in demo-only workspaces.");
    const result: { messageId: Id<"messages"> } = await ctx.runMutation(
      api.channels.mutations.simulateInbound,
      {
        businessId: args.businessId,
        contactId: contact._id,
        channelType: args.channel ?? conversation.lastChannel,
        body: args.body,
      },
    );
    return result.messageId;
  },
});

export const assign = mutation({
  args: { ...thread, assigneeUserId: v.union(v.string(), v.null()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { actor } = await editableThread(ctx, args);
    await assignConversation(ctx, {
      conversationId: args.conversationId,
      assigneeUserId: args.assigneeUserId,
      actor,
    });
    return null;
  },
});

export const setStatus = mutation({
  args: { ...thread, status },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { actor } = await editableThread(ctx, args);
    await setConversationStatus(ctx, {
      conversationId: args.conversationId,
      status: args.status,
      actor,
    });
    return null;
  },
});

export const markConverted = mutation({
  args: {
    ...thread,
    type: lit("booking", "quote", "sale", "visit", "other"),
    valueMinor: v.optional(v.number()),
    note: v.optional(v.string()),
  },
  returns: v.id("conversions"),
  handler: async (ctx, args) => {
    const { contact, actor } = await editableThread(ctx, args);
    return recordConversion(ctx, { ...args, contactId: contact._id, actor });
  },
});

export const scheduleFollowUp = mutation({
  args: {
    ...thread,
    title: v.string(),
    dueAt: v.number(),
    assigneeUserId: v.optional(v.string()),
    note: v.optional(v.string()),
  },
  returns: v.id("tasks"),
  handler: async (ctx, args) => {
    const { conversation, actor } = await editableThread(ctx, args);
    if (!Number.isFinite(args.dueAt) || args.dueAt <= Date.now())
      fail("VALIDATION", "Choose a follow-up time in the future.");
    return scheduleConversationFollowUp(ctx, {
      ...args,
      assigneeUserId:
        args.assigneeUserId ?? conversation.assigneeUserId ?? actor.userId,
      createdBy: actor.userId,
    });
  },
});
