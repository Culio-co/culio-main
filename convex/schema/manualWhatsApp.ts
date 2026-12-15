import { defineTable } from 'convex/server';
import { v } from 'convex/values';
export const businessValidators = {
  business_name: v.string(), business_type: v.string(), city: v.string(), language: v.string(),
  agent_name: v.optional(v.string()),
  description: v.string(), hours: v.string(), address: v.string(), services_and_prices: v.string(),
  booking_rule: v.string(), handoff: v.string(), refusals: v.string(),
};
// Merge these exports into the actual project's schema; preserve every existing table.
export const culioTables = {
  whatsapp_contacts: defineTable({
    account_sid: v.string(), sender_address: v.string(), whatsapp_id: v.union(v.string(), v.null()),
    phone_number: v.union(v.string(), v.null()),
    phone_source: v.union(v.literal('from'), v.literal('wa_id'), v.literal('manual'), v.null()),
    verified: v.boolean(), last_from: v.string(), last_to: v.string(), created_at: v.number(), updated_at: v.number(),
  }).index('by_account_sid_and_sender_address', ['account_sid', 'sender_address'])
    .index('by_account_sid_and_whatsapp_id', ['account_sid', 'whatsapp_id'])
    .index('by_account_sid_and_phone_number', ['account_sid', 'phone_number']),
  customers: defineTable({ ...businessValidators,
    setup_key: v.optional(v.string()), account_sid: v.union(v.string(), v.null()), auth_token: v.union(v.string(), v.null()),
    whatsapp_number: v.union(v.string(), v.null()), updated_at: v.number(),
  }).index('by_account_sid', ['account_sid']),
  manualMessages: defineTable({ account_sid: v.string(), customer_phone: v.string(),
    direction: v.union(v.literal('inbound'), v.literal('outbound')), body: v.string(),
    twilio_message_sid: v.union(v.string(), v.null()), created_at: v.number(),
  }).index('by_account_sid_and_customer_phone', ['account_sid', 'customer_phone'])
    .index('by_account_sid_and_twilio_message_sid', ['account_sid', 'twilio_message_sid']),
};

