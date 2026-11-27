import type { Doc, Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { EventInput, EventType } from "../core/events";
import { hmacSha256Hex } from "../lib/crypto";
import { fail, type ErrorCode } from "../lib/errors";
import { MINUTE, HOUR, DAY } from "../lib/time";
import { getEntitlements } from "../plans/lib";

// Spec §7.10: integration cards, the website form endpoint, outbound webhooks and the public API.

export type IntegrationKey =
  | "instagram" | "google_business" | "website_form" | "meta_ads" | "csv_import" | "zapier_webhook"
  | "booking" | "pos" | "shopify" | "calendar" | "hubspot" | "stripe";

export type IntegrationCard = {
  key: IntegrationKey; name: string; benefit: string; comingSoon?: boolean;
  /** Plan feature that gates setup (shown as a plan badge when missing). */
  feature?: "integrations" | "api_webhooks" | "qr_capture";
};

export const INTEGRATION_CARDS: IntegrationCard[] = [
  { key: "website_form", name: "Website form", benefit: "Turn website enquiries into leads in your Inbox.", feature: "integrations" },
  { key: "instagram", name: "Instagram", benefit: "A tracked chat link for your bio and stories.", feature: "qr_capture" },
  { key: "google_business", name: "Google Business Profile", benefit: "A tracked chat link for your Google listing.", feature: "qr_capture" },
  { key: "meta_ads", name: "Meta ads", benefit: "See which Click-to-WhatsApp ads bring in leads." },
  { key: "csv_import", name: "CSV import", benefit: "Bring in your existing customer list." },
  { key: "zapier_webhook", name: "Zapier or webhooks", benefit: "Send leads, replies and conversions to your other tools.", feature: "api_webhooks" },
  { key: "booking", name: "Booking tools", benefit: "Sync appointments and send reminders.", comingSoon: true },
  { key: "pos", name: "POS systems", benefit: "Record visits and sales automatically.", comingSoon: true },
  { key: "shopify", name: "Shopify", benefit: "Follow up on orders and abandoned carts.", comingSoon: true },
  { key: "calendar", name: "Calendars", benefit: "Remind customers about appointments.", comingSoon: true },
  { key: "hubspot", name: "HubSpot", benefit: "Keep contacts in sync with your CRM.", comingSoon: true },
  { key: "stripe", name: "Stripe", benefit: "Record payments as conversions.", comingSoon: true },
];

export const integrationCard = (key: string) => INTEGRATION_CARDS.find(card => card.key === key);

/** Event types an outbound webhook can subscribe to and the API can read. */
export const WEBHOOK_EVENTS = [
  "contact.created", "enquiry.created", "message.inbound", "conversion.recorded", "campaign.completed", "contact.opted_out",
] as const satisfies readonly EventType[];
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];
export const isWebhookEvent = (type: string): type is WebhookEvent => (WEBHOOK_EVENTS as readonly string[]).includes(type);

export const API_SCOPES = ["contacts:write", "messages:write", "events:read"] as const;
export type ApiScope = (typeof API_SCOPES)[number];

export const MAX_WEBHOOK_ENDPOINTS = 10;
export const MAX_API_KEYS = 20;
/** Attempts per delivery: the first try plus 5 retries (§7.10). */
export const MAX_DELIVERY_ATTEMPTS = 6;
export const RETRY_DELAYS_MS = [MINUTE, 5 * MINUTE, 30 * MINUTE, 2 * HOUR, 12 * HOUR];
export const AUTO_PAUSE_AFTER_FAILURES = 20;
export const DELIVERY_TIMEOUT_MS = 10_000;
export const DELIVERY_RETENTION_MS = 30 * DAY;

export const LEAD_BODY_LIMIT = 16 * 1024;
export const LEAD_RATE_PER_MINUTE = 30;
export const LEAD_REPLAY_WINDOW_MS = 10 * MINUTE;
export const API_BODY_LIMIT = 64 * 1024;
export const API_RATE_PER_MINUTE = 60;
/** The hidden form field bots fill in. A submission that sets it is accepted and dropped. */
export const HONEYPOT_FIELD = "company_website";

// ---------------------------------------------------------------------------------------------
// Rate limits and replay markers (table `requestGuards`, CC-A-17).

/**
 * Fixed one-minute window per key. Returns the seconds to wait when the limit is reached;
 * otherwise counts the request and returns null.
 */
export async function consumeRateLimit(ctx: MutationCtx, key: string, limit: number, windowMs = MINUTE): Promise<number | null> {
  const now = Date.now();
  const windowStart = now - (now % windowMs);
  const row = await ctx.db.query("requestGuards").withIndex("by_key", q => q.eq("key", key).eq("windowStart", windowStart)).first();
  if (row && row.count >= limit) return Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000));
  if (row) await ctx.db.patch(row._id, { count: row.count + 1 });
  else await ctx.db.insert("requestGuards", { key, windowStart, count: 1, expiresAt: windowStart + windowMs });
  return null;
}

/** True when `key` was already seen within `windowMs` (a replay); otherwise records it. */
export async function seenRecently(ctx: MutationCtx, key: string, windowMs: number): Promise<boolean> {
  const now = Date.now();
  const row = await ctx.db.query("requestGuards").withIndex("by_key", q => q.eq("key", key).eq("windowStart", 0)).first();
  if (row && row.expiresAt > now) return true;
  if (row) await ctx.db.patch(row._id, { count: row.count + 1, expiresAt: now + windowMs });
  else await ctx.db.insert("requestGuards", { key, windowStart: 0, count: 1, expiresAt: now + windowMs });
  return false;
}

// ---------------------------------------------------------------------------------------------
// Outbound webhooks.

const PRIVATE_HOST = /^(localhost|.*\.localhost|.*\.local|.*\.internal|0\.0\.0\.0|\[.*\])$/i;
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/** HTTPS only, no credentials, no private or loopback hosts. Returns the normalised URL. */
export function validateWebhookUrl(input: string): string {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    fail("VALIDATION", "Enter a full URL starting with https://.", { field: "url" });
  }
  if (url.protocol !== "https:") fail("VALIDATION", "Webhook URLs must start with https://.", { field: "url" });
  if (url.username || url.password) fail("VALIDATION", "Remove the user name and password from the URL.", { field: "url" });
  const host = url.hostname;
  const ip = IPV4.exec(host);
  const privateIp = ip && (() => {
    const [a, b] = [Number(ip[1]), Number(ip[2])];
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  })();
  if (PRIVATE_HOST.test(host) || privateIp || !host.includes(".")) fail("VALIDATION", "Use a public web address for the webhook.", { field: "url" });
  if (url.href.length > 500) fail("VALIDATION", "This URL is too long.", { field: "url" });
  return url.href;
}

/** The documented signature recipe: hex HMAC-SHA256 of `${timestamp}.${rawBody}` with the endpoint secret. */
export async function webhookSignature(secret: string, timestamp: number, rawBody: string): Promise<string> {
  return `sha256=${await hmacSha256Hex(secret, `${timestamp}.${rawBody}`)}`;
}

export type EventPayload = {
  id: string; type: string; createdAt: string;
  data: {
    summary: string; contact?: { id: string; firstName?: string; lastName?: string; phone: string; email?: string };
    conversationId?: string; campaign?: { id: string; name: string }; message?: { id: string; body: string; channel?: string };
    channel?: string; source?: string; value?: number; conversionType?: string;
  };
};

/** The JSON body for webhooks and `GET /api/v1/events`. Contacts are the business's own data. */
export async function eventPayload(ctx: QueryCtx | MutationCtx, eventId: Id<"events">, event: Pick<Doc<"events">, "type" | "at" | "summary" | "contactId" | "conversationId" | "campaignId" | "messageId" | "channel" | "source" | "value" | "metadata">): Promise<EventPayload> {
  const contact = event.contactId ? await ctx.db.get(event.contactId) : null;
  const campaign = event.campaignId ? await ctx.db.get(event.campaignId) : null;
  const message = event.type === "message.inbound" && event.messageId ? await ctx.db.get(event.messageId) : null;
  const data: EventPayload["data"] = { summary: event.summary };
  if (contact && contact.deletedAt === undefined) {
    data.contact = { id: contact._id, firstName: contact.firstName, lastName: contact.lastName, phone: contact.phone, email: contact.email };
  }
  if (event.conversationId) data.conversationId = event.conversationId;
  if (campaign) data.campaign = { id: campaign._id, name: campaign.name };
  if (message) data.message = { id: message._id, body: message.body, channel: message.channelType };
  if (event.channel) data.channel = event.channel;
  if (event.source) data.source = event.source;
  if (event.value !== undefined && event.type === "conversion.recorded") data.value = event.value;
  const conversionType = (event.metadata as Record<string, unknown> | undefined)?.conversionType;
  if (typeof conversionType === "string") data.conversionType = conversionType;
  return { id: eventId, type: event.type, createdAt: new Date(event.at).toISOString(), data };
}

/**
 * Called from `recordEvent` (§5.4): queues one signed delivery per subscribed endpoint.
 * No-op unless the event is a webhook event, the business has endpoints and `api_webhooks`.
 */
export async function enqueueWebhookDeliveries(ctx: MutationCtx, eventId: Id<"events">, event: EventInput & { at: number }): Promise<void> {
  if (!isWebhookEvent(event.type)) return;
  const endpoints = (await ctx.db.query("webhookEndpoints").withIndex("by_business", q => q.eq("businessId", event.businessId)).take(MAX_WEBHOOK_ENDPOINTS))
    .filter(endpoint => endpoint.status !== "paused" && endpoint.events.includes(event.type));
  if (endpoints.length === 0) return;
  const business = await ctx.db.get(event.businessId);
  if (!business || !(await getEntitlements(ctx, business)).features.api_webhooks) return;
  const payload = JSON.stringify(await eventPayload(ctx, eventId, { ...event, metadata: event.metadata as Doc<"events">["metadata"] }));
  for (const endpoint of endpoints) {
    const deliveryId = await ctx.db.insert("webhookDeliveries", {
      endpointId: endpoint._id, businessId: event.businessId, event: event.type, payload, status: "pending", attempts: 0, createdAt: event.at,
    });
    await ctx.scheduler.runAfter(0, internal.integrations.internal.deliver, { deliveryId });
  }
}

// ---------------------------------------------------------------------------------------------
// HTTP mapping for the public endpoints.

const STATUS: Record<ErrorCode, number> = {
  UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404, VALIDATION: 422, CONFLICT: 409, PLAN_LIMIT: 402,
  CHANNEL_NOT_READY: 409, SEND_BLOCKED: 422, INSUFFICIENT_CREDITS: 402, RATE_LIMITED: 429,
};
export const httpStatusFor = (code: ErrorCode) => STATUS[code];
/** Error details that are safe to return to API callers. */
export const PUBLIC_ERROR_DETAILS = ["field", "reason", "retryAfter", "feature", "limit"] as const;
