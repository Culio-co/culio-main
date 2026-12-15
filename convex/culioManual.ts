import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";

const contextFields = {
  business_name: v.string(), business_type: v.string(), city: v.string(), language: v.string(),
  agent_name: v.optional(v.string()),
  description: v.string(), hours: v.string(), address: v.string(), services_and_prices: v.string(),
  booking_rule: v.string(), handoff: v.string(), refusals: v.string(),
};
const senderFields = {
  account_sid: v.string(), auth_token: v.optional(v.string()), whatsapp_number: v.string(),
};
const customerFields = {
  ...contextFields, _id: v.id("customers"), _creationTime: v.number(),
  setup_key: v.optional(v.string()), updated_at: v.number(),
  account_sid: v.union(v.string(), v.null()), auth_token: v.union(v.string(), v.null()),
  whatsapp_number: v.union(v.string(), v.null()),
};
const messageFields = {
  account_sid: v.string(), customer_phone: v.string(),
  direction: v.union(v.literal("inbound"), v.literal("outbound")), body: v.string(),
  twilio_message_sid: v.union(v.string(), v.null()),
};

// Internal functions are invoked only by the server using its deployment credential.
// No public customer or credential endpoints are added to the existing Culio app.
export const byAccount = internalQuery({
  args: { account_sid: v.string() },
  returns: v.union(v.object(customerFields), v.null()),
  handler: async (ctx, args) => ctx.db.query("customers")
    .withIndex("by_account_sid", q => q.eq("account_sid", args.account_sid)).unique(),
});

export const history = internalQuery({
  args: { account_sid: v.string(), customer_phone: v.string() },
  returns: v.array(v.object({ ...messageFields, _id: v.id("manualMessages"), _creationTime: v.number(), created_at: v.number() })),
  handler: async (ctx, args) => {
    const rows = await ctx.db.query("manualMessages")
      .withIndex("by_account_sid_and_customer_phone", q =>
        q.eq("account_sid", args.account_sid).eq("customer_phone", args.customer_phone))
      .order("desc").take(20);
    return rows.reverse();
  },
});

export const recordMessage = internalMutation({
  args: messageFields,
  returns: v.boolean(),
  handler: async (ctx, message) => {
    if (message.twilio_message_sid !== null) {
      const duplicate = await ctx.db.query("manualMessages")
        .withIndex("by_account_sid_and_twilio_message_sid", q =>
          q.eq("account_sid", message.account_sid).eq("twilio_message_sid", message.twilio_message_sid))
        .unique();
      if (duplicate) return false;
    }
    await ctx.db.insert("manualMessages", { ...message, created_at: Date.now() });
    return true;
  },
});

export const listCustomers = internalQuery({
  args: {},
  returns: v.array(v.object({
    ...contextFields, _id: v.id("customers"), _creationTime: v.number(),
    setup_key: v.optional(v.string()), updated_at: v.number(),
    account_sid: v.union(v.string(), v.null()), whatsapp_number: v.union(v.string(), v.null()),
    has_auth_token: v.boolean(),
  })),
  handler: async ctx => (await ctx.db.query("customers").order("desc").take(250))
    .map(({ auth_token, ...safe }) => ({ ...safe, has_auth_token: !!auth_token })),
});

export const saveCustomer = internalMutation({
  args: {
    id: v.optional(v.id("customers")), context: v.object(contextFields),
    sender: v.optional(v.object(senderFields)),
  },
  returns: v.id("customers"),
  handler: async (ctx, args) => {
    const context = { ...args.context };
    for (const key of Object.keys(context) as (keyof typeof context)[]) {
      if (context[key] !== undefined) {
        if (context[key].length > (key === "agent_name" ? 100 : 12000)) throw new Error(`Invalid field: ${key}`);
        context[key] = context[key].trim();
      }
    }
    for (const key of ["business_name", "business_type", "city", "language"] as const) {
      if (!context[key]) throw new Error(`Required: ${key}`);
    }
    const old = args.id ? await ctx.db.get(args.id) : null;
    if (args.id && !old) throw new Error("Customer not found");
    let sender: { account_sid: string; auth_token: string; whatsapp_number: string } | undefined;
    if (args.sender) {
      const account_sid = args.sender.account_sid.trim();
      const whatsapp_number = args.sender.whatsapp_number.trim();
      const auth_token = args.sender.auth_token?.trim()
        || (old?.account_sid === account_sid ? old.auth_token : null);
      if (!/^AC[\da-fA-F]{32}$/.test(account_sid)) throw new Error("Account SID is invalid");
      if (!/^\+[1-9]\d{7,14}$/.test(whatsapp_number)) throw new Error("Use an E.164 WhatsApp number");
      if (!auth_token || !/^[\da-fA-F]{32}$/.test(auth_token)) throw new Error("Enter the sender account's auth token");
      const duplicate = await ctx.db.query("customers")
        .withIndex("by_account_sid", q => q.eq("account_sid", account_sid)).unique();
      if (duplicate && duplicate._id !== args.id) throw new Error("This Account SID belongs to another customer");
      sender = { account_sid, auth_token, whatsapp_number };
    }
    const fields = { ...context, ...sender, updated_at: Date.now() };
    if (args.id) { await ctx.db.patch(args.id, fields); return args.id; }
    return ctx.db.insert("customers", { account_sid: null, auth_token: null, whatsapp_number: null, ...fields });
  },
});
