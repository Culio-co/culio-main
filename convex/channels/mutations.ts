import { v } from "convex/values";
import { mutation } from "../_generated/server";
import { requireContact, upsertContactByPhone } from "../core/contacts";
import { recordEvent } from "../core/events";
import { notifyTeam } from "../core/hooks";
import { audit, requirePermission } from "../core/tenancy";
import { enqueueMessage } from "../messaging/lib";
import { isDemoProvider } from "../messaging/providers";
import { fail } from "../lib/errors";
import { normalizePhone } from "../lib/phone";
import { channelType } from "../schema/_shared";
import { receiveInbound } from "../messaging/inbound";
import { ensureDemoChannels, findDemoChannel } from "./lib";

/**
 * Spec §5.7: simulate a customer message on a DEMO channel `[inbox.manage]` (Inbox dev control,
 * demos and tests). Runs the real inbound pipeline. Refuses when the business has no connected
 * demo channel of that type, so it can never inject messages into a live channel.
 */
export const simulateInbound = mutation({
  args: {
    businessId: v.id("businesses"), contactId: v.optional(v.id("contacts")), phone: v.optional(v.string()),
    body: v.string(), channelType, refToken: v.optional(v.string()),
  },
  returns: v.object({ messageId: v.id("messages"), conversationId: v.id("conversations"), contactId: v.id("contacts") }),
  handler: async (ctx, args) => {
    const { business } = await requirePermission(ctx, args.businessId, "inbox.manage");
    const channel = await findDemoChannel(ctx, business._id, args.channelType);
    if (!channel) fail("CHANNEL_NOT_READY", "Simulated messages are only available on the demo channel.");
    const body = args.body.trim();
    if (!body || body.length > 4_096) fail("VALIDATION", "Write a message between 1 and 4,096 characters.", { field: "body" });
    let phone: string;
    if (args.contactId) phone = (await requireContact(ctx, args.contactId, business._id)).phone;
    else {
      const normalized = args.phone ? normalizePhone(args.phone, business.country) : null;
      if (!normalized) fail("VALIDATION", "Enter a valid phone number, including the country code for international numbers.", { field: "phone" });
      phone = normalized.phone;
    }
    const result = await receiveInbound(ctx, {
      channelId: channel._id, from: phone, body: args.refToken ? `${body} (ref ${args.refToken})` : body,
    });
    if (result.status !== "received") fail("VALIDATION", "This message could not be simulated.");
    return { messageId: result.messageId, conversationId: result.conversationId, contactId: result.contactId };
  },
});

/** "Continue with demo channel": creates or reconnects the demo WhatsApp and SMS channels `[channels.manage]`. */
export const connectDemo = mutation({
  args: { businessId: v.id("businesses") },
  returns: v.object({ whatsapp: v.id("channels"), sms: v.id("channels") }),
  handler: async (ctx, { businessId }) => {
    const { user } = await requirePermission(ctx, businessId, "channels.manage");
    const result = await ensureDemoChannels(ctx, businessId);
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "channel.demo_connected", entityType: "channel", entityId: result.whatsapp, summary: "Connected the demo channels." });
    return result;
  },
});

/** Makes a connected channel the default for its type `[channels.manage]`. */
export const setDefault = mutation({
  args: { businessId: v.id("businesses"), channelId: v.id("channels") },
  returns: v.null(),
  handler: async (ctx, { businessId, channelId }) => {
    const { user } = await requirePermission(ctx, businessId, "channels.manage");
    const channel = await ctx.db.get(channelId);
    if (!channel || channel.businessId !== businessId) fail("NOT_FOUND", "This channel no longer exists.");
    if (channel.status !== "connected") fail("CHANNEL_NOT_READY", "Only connected channels can be the default.");
    if (!channel.isDefault) await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "channel.default_changed", entityType: "channel", entityId: channel._id, summary: `Made ${channel.displayName} the default ${channel.type === "sms" ? "SMS" : "WhatsApp"} channel.` });
    const sameType = await ctx.db.query("channels").withIndex("by_business_type", q => q.eq("businessId", businessId).eq("type", channel.type)).take(50);
    for (const row of sameType) if (row.isDefault !== (row._id === channelId)) await ctx.db.patch(row._id, { isDefault: row._id === channelId, updatedAt: Date.now() });
    return null;
  },
});

/** Disconnects a channel `[channels.manage]`: sends stop with channel_disconnected; the team is told. */
export const disconnect = mutation({
  args: { businessId: v.id("businesses"), channelId: v.id("channels") },
  returns: v.null(),
  handler: async (ctx, { businessId, channelId }) => {
    const { user } = await requirePermission(ctx, businessId, "channels.manage");
    const channel = await ctx.db.get(channelId);
    if (!channel || channel.businessId !== businessId) fail("NOT_FOUND", "This channel no longer exists.");
    if (channel.status === "disconnected") return null;
    const now = Date.now();
    await ctx.db.patch(channelId, { status: "disconnected", updatedAt: now });
    const name = `${channel.type === "sms" ? "SMS" : "WhatsApp"} channel "${channel.displayName}"`;
    await recordEvent(ctx, { businessId, type: "channel.status_changed", at: now, showInFeed: true, summary: `${name} was disconnected.`, actorUserId: user._id, channel: channel.type, metadata: { status: "disconnected" } });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "channel.disconnected", entityType: "channel", entityId: channelId, summary: `Disconnected ${name}.` });
    await notifyTeam(ctx, { businessId, to: { permission: "channels.manage" }, type: "channel_disconnected", title: `${name} disconnected`, href: `/dashboard/channels/${channel.type}`, severity: "critical" });
    return null;
  },
});

/**
 * Setup wizard test message to your own number `[channels.manage]`. WhatsApp can only start a
 * conversation with an approved template, so a WhatsApp test uses the first approved one.
 */
export const sendTest = mutation({
  args: { businessId: v.id("businesses"), channelType, phone: v.string() },
  returns: v.object({ messageId: v.id("messages"), demo: v.boolean() }),
  handler: async (ctx, args) => {
    const { user, business } = await requirePermission(ctx, args.businessId, "channels.manage");
    const normalized = normalizePhone(args.phone, business.country);
    if (!normalized) fail("VALIDATION", "Enter a valid phone number, including the country code for international numbers.", { field: "phone" });
    const { contactId } = await upsertContactByPhone(ctx, {
      businessId: business._id, phone: normalized.phone, source: "manual", sourceDetail: "channel_test",
      actor: { type: "user", userId: user._id }, defaults: { firstName: user.name.split(" ")[0] || undefined, lifecycleStage: "lead" },
    });
    let templateId;
    if (args.channelType === "whatsapp") {
      const approved = await ctx.db.query("templates").withIndex("by_business_status", q => q.eq("businessId", business._id).eq("status", "approved")).take(50);
      templateId = approved.find(template => template.channel !== "sms")?._id;
    }
    const result = await enqueueMessage(ctx, {
      businessId: business._id, contactId, channel: args.channelType, purpose: "service", isTest: true, templateId,
      body: templateId ? undefined : `This is a test message from ${business.name} on Culio.`, source: { type: "agent", userId: user._id },
    });
    if (!result.ok) fail("SEND_BLOCKED", result.reason === "window_closed" ? "WhatsApp needs an approved template to start a conversation. Approve a template, then try again." : "The test message couldn't be sent.", { reason: result.reason });
    const message = await ctx.db.get(result.messageId);
    const channel = message?.channelId ? await ctx.db.get(message.channelId) : null;
    return { messageId: result.messageId, demo: isDemoProvider(channel?.provider) };
  },
});
