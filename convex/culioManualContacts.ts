import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";

const nullableString = v.union(v.string(), v.null());
const contactFields = {
  account_sid: v.string(), sender_address: v.string(), whatsapp_id: nullableString,
  phone_number: nullableString,
  phone_source: v.union(v.literal("from"), v.literal("wa_id"), v.literal("manual"), v.null()),
  verified: v.boolean(), last_from: v.string(), last_to: v.string(),
  created_at: v.number(), updated_at: v.number(),
};
const contactResult = v.object({ ...contactFields, _id: v.id("whatsapp_contacts"), _creationTime: v.number() });

async function lookup(ctx: QueryCtx, account: string, address: string, whatsappId: string | null) {
  const byAddress = await ctx.db.query("whatsapp_contacts")
    .withIndex("by_account_sid_and_sender_address", q => q.eq("account_sid", account).eq("sender_address", address)).unique();
  if (byAddress) return byAddress;
  if (whatsappId) return ctx.db.query("whatsapp_contacts")
    .withIndex("by_account_sid_and_whatsapp_id", q => q.eq("account_sid", account).eq("whatsapp_id", whatsappId)).unique();
  return null;
}

export const captureContact = internalMutation({
  args: { account_sid: v.string(), from_address: v.string(), to_address: v.string(),
    whatsapp_id: nullableString, phone_number: nullableString,
    phone_source: v.union(v.literal("from"), v.literal("wa_id"), v.null()), verified: v.boolean() },
  returns: contactResult,
  handler: async (ctx, args) => {
    if (!/^AC[\da-fA-F]{32}$/.test(args.account_sid)
      || !args.from_address || args.from_address.length > 200 || args.to_address.length > 200) throw new Error("Invalid contact address");
    if (args.phone_number !== null && !/^\+[1-9]\d{7,14}$/.test(args.phone_number)) throw new Error("Invalid contact phone");
    if (args.whatsapp_id !== null && !/^whatsapp:[A-Z]{2}\.(?:ENT\.)?[A-Za-z0-9]{1,128}$/.test(args.whatsapp_id)) throw new Error("Invalid WhatsApp ID");
    let old = await lookup(ctx, args.account_sid, args.from_address, args.whatsapp_id);
    if (!old && args.phone_number) old = await ctx.db.query("whatsapp_contacts")
      .withIndex("by_account_sid_and_phone_number", q => q.eq("account_sid", args.account_sid).eq("phone_number", args.phone_number)).unique();
    const protectedPhone = old && (old.verified || old.phone_source === "manual");
    const canUpdatePhone = args.phone_number !== null && (!protectedPhone || args.verified);
    // A previously observed but unverified number is not promoted by an ID-only signed request.
    const discardUnverifiedPhone = args.verified && old && !old.verified && old.phone_source !== "manual" && !args.phone_number;
    const fields = {
      account_sid: args.account_sid, sender_address: old?.sender_address ?? args.from_address,
      whatsapp_id: old?.whatsapp_id ?? args.whatsapp_id,
      phone_number: canUpdatePhone ? args.phone_number : discardUnverifiedPhone ? null : old?.phone_number ?? null,
      phone_source: canUpdatePhone ? args.phone_source : discardUnverifiedPhone ? null : old?.phone_source ?? null,
      verified: args.verified || old?.verified || false,
      last_from: args.from_address, last_to: args.to_address,
      created_at: old?.created_at ?? Date.now(), updated_at: Date.now(),
    };
    if (old) { await ctx.db.patch(old._id, fields); return (await ctx.db.get(old._id))!; }
    const id = await ctx.db.insert("whatsapp_contacts", fields);
    return (await ctx.db.get(id))!;
  },
});

export const listContacts = internalQuery({
  args: {}, returns: v.array(contactResult),
  handler: async ctx => ctx.db.query("whatsapp_contacts").order("desc").take(250),
});

export const setContactPhone = internalMutation({
  args: { account_sid: v.string(), sender_address: v.string(), phone_number: v.string() },
  returns: contactResult,
  handler: async (ctx, args) => {
    if (!/^\+[1-9]\d{7,14}$/.test(args.phone_number)) throw new Error("Use an E.164 phone number");
    const whatsappId = /^whatsapp:[A-Z]{2}\.(?:ENT\.)?[A-Za-z0-9]{1,128}$/.test(args.sender_address) ? args.sender_address : null;
    const old = await lookup(ctx, args.account_sid, args.sender_address, whatsappId);
    if (!old) throw new Error("Contact not found; send one WhatsApp message first");
    const duplicate = await ctx.db.query("whatsapp_contacts")
      .withIndex("by_account_sid_and_phone_number", q => q.eq("account_sid", args.account_sid).eq("phone_number", args.phone_number)).unique();
    if (duplicate && duplicate._id !== old._id) throw new Error("Phone belongs to another contact");
    await ctx.db.patch(old._id, { phone_number: args.phone_number, phone_source: "manual", updated_at: Date.now() });
    return (await ctx.db.get(old._id))!;
  },
});
