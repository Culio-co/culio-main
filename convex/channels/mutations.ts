import { v } from "convex/values";
import { mutation } from "../_generated/server";
import { requireContact } from "../core/contacts";
import { requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { normalizePhone } from "../lib/phone";
import { channelType } from "../schema/_shared";
import { receiveInbound } from "../messaging/inbound";
import { findDemoChannel } from "./lib";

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
