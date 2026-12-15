import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { contactDisplayName, requireContact } from "../core/contacts";
import { appendMessage } from "../core/conversations";
import { bumpEntityStat, recordEvent } from "../core/events";
import { audit, auditActor, type Actor } from "../core/tenancy";
import { fail } from "../lib/errors";
import { DAY } from "../lib/time";

export async function requireThread(
  ctx: QueryCtx,
  businessId: Id<"businesses">,
  conversationId: Id<"conversations">,
) {
  const conversation = await ctx.db.get(conversationId);
  if (!conversation || conversation.businessId !== businessId)
    fail("NOT_FOUND", "This conversation is unavailable.");
  const contact = await requireContact(ctx, conversation.contactId, businessId);
  return { conversation, contact };
}

async function threadById(ctx: QueryCtx, id: Id<"conversations">) {
  const conversation = await ctx.db.get(id);
  if (!conversation) fail("NOT_FOUND", "This conversation is unavailable.");
  return {
    conversation,
    contact: await requireContact(
      ctx,
      conversation.contactId,
      conversation.businessId,
    ),
  };
}

export async function appendInternal(
  ctx: MutationCtx,
  conversation: Doc<"conversations">,
  body: string,
  actor: Actor,
  kind: "note" | "system",
) {
  return appendMessage(
    ctx,
    {
      businessId: conversation.businessId,
      contactId: conversation.contactId,
      conversationId: conversation._id,
      direction: "internal",
      kind,
      body,
      status: "note",
      sourceType: kind === "system" ? "system" : "agent",
      sentByUserId: actor.userId,
    },
    { preservePreview: kind === "system" },
  );
}

const statusLabels: Record<Doc<"conversations">["status"], string> = {
  open: "Conversation reopened.",
  waiting_on_customer: "Waiting on the customer.",
  converted: "Conversation marked as converted.",
  closed: "Conversation closed.",
  spam: "Conversation marked as spam.",
};

export async function setConversationStatus(
  ctx: MutationCtx,
  args: {
    conversationId: Id<"conversations">;
    status: Doc<"conversations">["status"];
    actor: Actor;
  },
): Promise<void> {
  const { conversation } = await threadById(ctx, args.conversationId);
  if (conversation.status === args.status) return;
  const at = Date.now();
  await ctx.db.patch(conversation._id, {
    status: args.status,
    closedAt: args.status === "closed" ? at : undefined,
    ...(args.status === "converted" ? { convertedAt: at } : {}),
  });
  const summary = statusLabels[args.status];
  await appendInternal(ctx, conversation, summary, args.actor, "system");
  await audit(ctx, {
    businessId: conversation.businessId,
    ...auditActor(args.actor),
    action:
      args.status === "closed"
        ? "conversation.closed"
        : "conversation.status_changed",
    entityType: "conversation",
    entityId: conversation._id,
    summary,
    metadata: { from: conversation.status, to: args.status },
  });
  if (args.status === "closed") {
    await recordEvent(ctx, {
      businessId: conversation.businessId,
      type: "conversation.closed",
      channel: conversation.lastChannel,
      at,
      summary,
      showInFeed: true,
      contactId: conversation.contactId,
      conversationId: conversation._id,
      actorUserId: args.actor.userId,
      value: Math.max(
        0,
        at - (conversation.firstInboundAt ?? conversation.createdAt),
      ),
    });
  }
}

async function attributedMessage(
  ctx: QueryCtx,
  conversation: Doc<"conversations">,
  at: number,
) {
  return ctx.db
    .query("messages")
    .withIndex("by_conversation", (q) =>
      q
        .eq("conversationId", conversation._id)
        .gte("createdAt", at - 7 * DAY)
        .lte("createdAt", at),
    )
    .filter((q) =>
      q.and(
        q.eq(q.field("businessId"), conversation.businessId),
        q.eq(q.field("direction"), "outbound"),
        q.or(
          q.neq(q.field("campaignId"), undefined),
          q.neq(q.field("automationId"), undefined),
        ),
        q.or(
          q.eq(q.field("status"), "sent"),
          q.eq(q.field("status"), "delivered"),
          q.eq(q.field("status"), "read"),
        ),
      ),
    )
    .order("desc")
    .first();
}

async function wasDormant(
  ctx: QueryCtx,
  contact: Doc<"contacts">,
  message: Doc<"messages">,
) {
  const previous = await ctx.db
    .query("messages")
    .withIndex("by_conversation", (q) =>
      q
        .eq("conversationId", message.conversationId)
        .lt("createdAt", message.createdAt),
    )
    .filter((q) =>
      q.or(
        q.eq(q.field("direction"), "inbound"),
        q.and(
          q.eq(q.field("sourceType"), "agent"),
          q.eq(q.field("direction"), "outbound"),
          q.neq(q.field("status"), "failed"),
        ),
      ),
    )
    .order("desc")
    .first();
  const interaction = Math.max(
    contact.createdAt,
    previous?.createdAt ?? 0,
    ...[contact.lastInteractionAt, contact.lastVisitAt].filter(
      (value): value is number =>
        value !== undefined && value <= message.createdAt,
    ),
  );
  return message.createdAt - interaction > 60 * DAY;
}

export async function recordConversion(
  ctx: MutationCtx,
  args: {
    businessId: Id<"businesses">;
    contactId: Id<"contacts">;
    conversationId?: Id<"conversations">;
    type: Doc<"conversions">["type"];
    valueMinor?: number;
    note?: string;
    actor: Actor;
  },
): Promise<Id<"conversions">> {
  const { businessId, contactId, actor } = args;
  const contact = await requireContact(ctx, contactId, businessId);
  const business = await ctx.db.get(businessId);
  if (!business) fail("NOT_FOUND", "This workspace is unavailable.");
  const note = args.note?.trim() || undefined;
  if (
    (note?.length ?? 0) > 5000 ||
    (args.valueMinor !== undefined &&
      (!Number.isSafeInteger(args.valueMinor) || args.valueMinor < 0))
  )
    fail(
      "VALIDATION",
      "Enter a non-negative conversion value and a note of up to 5,000 characters.",
    );
  const conversation = args.conversationId
    ? await ctx.db.get(args.conversationId)
    : await ctx.db
        .query("conversations")
        .withIndex("by_business_contact", (q) =>
          q.eq("businessId", businessId).eq("contactId", contactId),
        )
        .first();
  if (
    (args.conversationId && !conversation) ||
    (conversation &&
      (conversation.businessId !== businessId ||
        conversation.contactId !== contactId))
  )
    fail("NOT_FOUND", "This conversation is unavailable.");

  const at = Date.now();
  const message = conversation
    ? await attributedMessage(ctx, conversation, at)
    : null;
  const [campaign, automation, capture] = await Promise.all([
    message?.campaignId ? ctx.db.get(message.campaignId) : null,
    message?.automationId ? ctx.db.get(message.automationId) : null,
    conversation?.sourceCaptureLinkId
      ? ctx.db.get(conversation.sourceCaptureLinkId)
      : null,
  ]);
  const campaignId =
    campaign?.businessId === businessId ? campaign._id : undefined;
  const automationId =
    automation?.businessId === businessId ? automation._id : undefined;
  const reactivation = message
    ? await wasDormant(ctx, contact, message)
    : false;
  const source = contact.source;
  const id = await ctx.db.insert("conversions", {
    businessId,
    contactId,
    conversationId: conversation?._id,
    type: args.type,
    note,
    at,
    valueMinor: args.valueMinor,
    currency: args.valueMinor === undefined ? undefined : business.currency,
    branchId: contact.branchId ?? conversation?.branchId,
    channel: message?.channelType ?? conversation?.lastChannel,
    campaignId,
    automationId,
    reactivation,
    source,
    markedBy: actor.userId ?? "automation",
  });
  if (conversation && conversation.status !== "spam")
    await setConversationStatus(ctx, {
      conversationId: conversation._id,
      status: "converted",
      actor,
    });
  if (campaignId) {
    const recipient = await ctx.db
      .query("campaignRecipients")
      .withIndex("by_campaign_contact", (q) =>
        q.eq("campaignId", campaignId).eq("contactId", contactId),
      )
      .first();
    if (recipient && recipient.convertedAt === undefined) {
      await ctx.db.patch(recipient._id, { convertedAt: at, updatedAt: at });
      await bumpEntityStat(ctx, {
        businessId,
        entityType: "campaign",
        entityId: campaignId,
        counts: { conversions: 1 },
      });
    }
  }
  if (automationId)
    await bumpEntityStat(ctx, {
      businessId,
      entityType: "automation",
      entityId: automationId,
      counts: { conversions: 1 },
    });
  if (capture?.businessId === businessId)
    await bumpEntityStat(ctx, {
      businessId,
      entityType: "captureLink",
      entityId: capture._id,
      counts: { conversions: 1 },
    });
  const summary = `Recorded a conversion for ${contactDisplayName(contact)} (${args.type}).`;
  await audit(ctx, {
    businessId,
    ...auditActor(actor),
    action: "conversion.recorded",
    entityType: "conversion",
    entityId: id,
    summary,
  });
  await recordEvent(ctx, {
    businessId,
    type: "conversion.recorded",
    at,
    contactId,
    conversationId: conversation?._id,
    campaignId,
    automationId,
    captureLinkId: capture?.businessId === businessId ? capture._id : undefined,
    source,
    channel: message?.channelType ?? conversation?.lastChannel,
    value: args.valueMinor,
    actorUserId: actor.userId,
    showInFeed: true,
    summary,
    metadata: {
      conversionType: args.type,
      currency: args.valueMinor === undefined ? undefined : business.currency,
      reactivation,
      goal: campaignId ? campaign?.goal : undefined,
      segmentId: campaignId ? campaign?.audience.segmentId : undefined,
    },
  });
  return id;
}
