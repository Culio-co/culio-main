import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "../_generated/server";
import { startRun } from "../automations/lib";
import { contactDisplayName, findContactByPhone, patchContact, setConsent, setTags, upsertContactByPhone, type ContactPatch } from "../core/contacts";
import { appendMessage, getOrCreateConversation } from "../core/conversations";
import { recordEvent } from "../core/events";
import { notifyTeam } from "../core/hooks";
import { audit, requirePermission, type Actor } from "../core/tenancy";
import { decryptSecret, messagingKey } from "../lib/crypto";
import { appError, fail } from "../lib/errors";
import { normalizePhone } from "../lib/phone";
import { MINUTE } from "../lib/time";
import { enqueueMessage } from "../messaging/lib";
import { requireFeature } from "../plans/lib";
import {
  API_RATE_PER_MINUTE, API_SCOPES, AUTO_PAUSE_AFTER_FAILURES, DELIVERY_RETENTION_MS, DELIVERY_TIMEOUT_MS, LEAD_RATE_PER_MINUTE,
  LEAD_REPLAY_WINDOW_MS, MAX_API_KEYS, MAX_DELIVERY_ATTEMPTS, MAX_WEBHOOK_ENDPOINTS, RETRY_DELAYS_MS, WEBHOOK_EVENTS,
  consumeRateLimit, eventPayload, isWebhookEvent, seenRecently, validateWebhookUrl, webhookSignature,
} from "./lib";

const MAX_ENROL = 200;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const apiActor: Actor = { type: "api" };

/** Result of the guard step of a public request; errors are returned (not thrown) so the counters commit. */
const guardResult = v.union(
  v.object({ ok: v.literal(true), businessId: v.id("businesses"), keyId: v.optional(v.id("apiKeys")) }),
  v.object({ ok: v.literal(false), code: v.string(), message: v.string(), retryAfter: v.optional(v.number()) }),
);

// ---------------------------------------------------------------------------------------------
// Secrets are generated in actions (actions.ts) and stored here with the caller's permissions.

export const storeApiKey = internalMutation({
  args: { businessId: v.id("businesses"), name: v.string(), scopes: v.array(v.string()), prefix: v.string(), keyHash: v.string() },
  returns: v.id("apiKeys"),
  handler: async (ctx, args) => {
    const { user, business } = await requirePermission(ctx, args.businessId, "integrations.manage");
    await requireFeature(ctx, business, "api_webhooks");
    const name = args.name.trim().slice(0, 60);
    if (!name) fail("VALIDATION", "Give the key a name, such as the tool that will use it.", { field: "name" });
    const scopes = [...new Set(args.scopes)];
    if (scopes.length === 0 || scopes.some(scope => !(API_SCOPES as readonly string[]).includes(scope))) {
      fail("VALIDATION", "Choose what the key can do.", { field: "scopes" });
    }
    const active = (await ctx.db.query("apiKeys").withIndex("by_business", q => q.eq("businessId", args.businessId)).take(200)).filter(key => key.revokedAt === undefined);
    if (active.length >= MAX_API_KEYS) fail("CONFLICT", `Revoke an unused key first (at most ${MAX_API_KEYS}).`);
    const keyId = await ctx.db.insert("apiKeys", {
      businessId: args.businessId, name, prefix: args.prefix, keyHash: args.keyHash, scopes, createdBy: user._id, createdAt: Date.now(),
    });
    await audit(ctx, { businessId: args.businessId, actorType: "user", actorUserId: user._id, action: "api_key.created", entityType: "apiKey", entityId: keyId, summary: `Created API key “${name}” (${args.prefix}…).`, metadata: { scopes } });
    return keyId;
  },
});

async function requireEndpointInput(ctx: MutationCtx, businessId: Id<"businesses">, url: string, events: string[]) {
  const membership = await requirePermission(ctx, businessId, "integrations.manage");
  await requireFeature(ctx, membership.business, "api_webhooks");
  const normalized = validateWebhookUrl(url);
  const unique = [...new Set(events)];
  if (unique.length === 0 || unique.some(event => !isWebhookEvent(event))) fail("VALIDATION", "Choose at least one event.", { field: "events" });
  return { ...membership, url: normalized, events: unique };
}

export const storeWebhookEndpoint = internalMutation({
  args: { businessId: v.id("businesses"), url: v.string(), events: v.array(v.string()), secretCiphertext: v.string(), iv: v.string() },
  returns: v.id("webhookEndpoints"),
  handler: async (ctx, args) => {
    const { user, url, events } = await requireEndpointInput(ctx, args.businessId, args.url, args.events);
    const existing = await ctx.db.query("webhookEndpoints").withIndex("by_business", q => q.eq("businessId", args.businessId)).take(MAX_WEBHOOK_ENDPOINTS + 1);
    if (existing.length >= MAX_WEBHOOK_ENDPOINTS) fail("CONFLICT", `Delete an endpoint first (at most ${MAX_WEBHOOK_ENDPOINTS}).`);
    const endpointId = await ctx.db.insert("webhookEndpoints", {
      businessId: args.businessId, url, events, secretCiphertext: args.secretCiphertext, iv: args.iv, status: "active", failureCount: 0,
      createdBy: user._id, createdAt: Date.now(),
    });
    await audit(ctx, { businessId: args.businessId, actorType: "user", actorUserId: user._id, action: "webhook.created", entityType: "webhookEndpoint", entityId: endpointId, summary: `Added webhook ${new URL(url).host}.`, metadata: { events } });
    return endpointId;
  },
});

export const storeWebhookSecret = internalMutation({
  args: { businessId: v.id("businesses"), endpointId: v.id("webhookEndpoints"), secretCiphertext: v.string(), iv: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(ctx, args.businessId, "integrations.manage");
    const endpoint = await ctx.db.get(args.endpointId);
    if (!endpoint || endpoint.businessId !== args.businessId) fail("NOT_FOUND", "This webhook no longer exists.");
    await ctx.db.patch(endpoint._id, { secretCiphertext: args.secretCiphertext, iv: args.iv });
    await audit(ctx, { businessId: args.businessId, actorType: "user", actorUserId: user._id, action: "webhook.secret_rotated", entityType: "webhookEndpoint", entityId: endpoint._id, summary: `Rotated the signing secret for ${new URL(endpoint.url).host}.` });
    return null;
  },
});

// ---------------------------------------------------------------------------------------------
// Website form: POST /hooks/lead/<publicKey> (§7.10).

export const guardLead = internalMutation({
  args: { publicKey: v.string(), bodyHash: v.string() },
  returns: guardResult,
  handler: async (ctx, { publicKey, bodyHash }) => {
    const integration = await ctx.db.query("integrations").withIndex("by_public_key", q => q.eq("publicKey", publicKey)).first();
    if (!integration || integration.key !== "website_form" || integration.status !== "connected") {
      return { ok: false as const, code: "NOT_FOUND", message: "This form is not connected." };
    }
    const business = await ctx.db.get(integration.businessId);
    if (!business) return { ok: false as const, code: "NOT_FOUND", message: "This form is not connected." };
    const retryAfter = await consumeRateLimit(ctx, `lead:${integration._id}`, LEAD_RATE_PER_MINUTE);
    if (retryAfter !== null) return { ok: false as const, code: "RATE_LIMITED", message: "Too many submissions. Please try again in a minute.", retryAfter };
    if (await seenRecently(ctx, `lead-replay:${bodyHash}`, LEAD_REPLAY_WINDOW_MS)) {
      return { ok: false as const, code: "CONFLICT", message: "This form was already submitted." };
    }
    return { ok: true as const, businessId: integration.businessId };
  },
});

export const submitLead = internalMutation({
  args: {
    publicKey: v.string(), name: v.string(), phone: v.string(), email: v.optional(v.string()), message: v.optional(v.string()),
    consent: v.boolean(), source: v.optional(v.string()),
  },
  returns: v.object({ contactId: v.id("contacts"), conversationId: v.id("conversations"), created: v.boolean() }),
  handler: async (ctx, args) => {
    const integration = await ctx.db.query("integrations").withIndex("by_public_key", q => q.eq("publicKey", args.publicKey)).first();
    if (!integration || integration.key !== "website_form" || integration.status !== "connected") fail("NOT_FOUND", "This form is not connected.");
    const business = await ctx.db.get(integration.businessId);
    if (!business || business.deletionRequestedAt !== undefined) fail("NOT_FOUND", "This form is not connected.");
    await requireFeature(ctx, business, "integrations");
    const name = args.name.replace(/\s+/g, " ").trim().slice(0, 80);
    if (!name) fail("VALIDATION", "Enter your name.", { field: "name" });
    if (!normalizePhone(args.phone, business.country)) fail("VALIDATION", "Enter a valid phone number, including the country code for international numbers.", { field: "phone" });
    const email = args.email?.trim().slice(0, 120) || undefined;
    if (email && !EMAIL.test(email)) fail("VALIDATION", "Enter a valid email address.", { field: "email" });
    const text = args.message?.trim().slice(0, 2000) ?? "";
    const sourceDetail = args.source?.trim().slice(0, 60) || "website_form";
    const [firstName, ...rest] = name.split(" ");
    const lastName = rest.join(" ") || undefined;
    const customer: Actor = { type: "customer" };
    const now = Date.now();

    const { contactId, created } = await upsertContactByPhone(ctx, {
      businessId: business._id, phone: args.phone, source: "website", sourceDetail, actor: customer,
      defaults: { firstName, lastName, email, ...(args.consent ? { consent: { status: "granted" as const, source: "website_form", capturedAt: now } } : {}) },
    });
    if (!created) {
      const contact = (await ctx.db.get(contactId))!;
      const patch: ContactPatch = {};
      if (!contact.firstName) { patch.firstName = firstName; patch.lastName = lastName; }
      if (!contact.email && email) patch.email = email;
      if (Object.keys(patch).length) await patchContact(ctx, contactId, patch, customer);
      // A tick in the form grants consent, but never overrides an opt-out.
      if (args.consent && (contact.consent.status === "unknown" || contact.consent.status === "service_only")) {
        await setConsent(ctx, { contactId, status: "granted", source: "website_form", actor: customer });
      }
    }
    const contact = (await ctx.db.get(contactId))!;
    const conversationId = await getOrCreateConversation(ctx, { businessId: business._id, contactId, channelType: contact.whatsapp === "no" ? "sms" : "whatsapp" });
    const lines = [`Website form from ${name}`, `Phone: ${contact.phone}`, ...(email ? [`Email: ${email}`] : []), ...(text ? [`Message: ${text}`] : []), `Marketing consent: ${args.consent ? "yes" : "not given"}`];
    const messageId = await appendMessage(ctx, {
      businessId: business._id, conversationId, contactId, direction: "internal", kind: "system", body: lines.join("\n"),
      status: "note", sourceType: "system",
    });
    // A form enquiry waits for a reply like an inbound message does (kernel-owned conversation fields).
    const conversation = (await ctx.db.get(conversationId))!;
    const settings = await ctx.db.query("businessSettings").withIndex("by_business", q => q.eq("businessId", business._id)).first();
    await ctx.db.patch(conversationId, {
      needsReply: true, unreadCount: conversation.unreadCount + 1, slaDueAt: now + (settings?.messaging.followUpSlaMinutes ?? 60) * MINUTE,
      ...(conversation.status === "closed" || conversation.status === "waiting_on_customer" ? { status: "open" as const } : {}),
    });
    await ctx.db.patch(contactId, { lastInteractionAt: now, updatedAt: now });
    await recordEvent(ctx, {
      businessId: business._id, type: "enquiry.created", at: now, showInFeed: true, summary: `New website enquiry from ${contactDisplayName(contact)}.`,
      contactId, conversationId, messageId, source: "website",
    });
    await notifyTeam(ctx, {
      businessId: business._id, to: { permission: "inbox.manage" }, type: "enquiry.new", title: `New website enquiry from ${contactDisplayName(contact)}`,
      body: (text || "Submitted the website form.").slice(0, 140), href: `/dashboard/inbox/${conversationId}`, severity: "info",
    });
    await ctx.db.patch(integration._id, { lastActivityAt: now });
    return { contactId, conversationId, created };
  },
});

// ---------------------------------------------------------------------------------------------
// Public API: Bearer keys, scopes, 60 requests a minute per key (§7.10).

export const authorizeApiRequest = internalMutation({
  args: { keyHash: v.string(), scope: v.string() },
  returns: guardResult,
  handler: async (ctx, { keyHash, scope }) => {
    const key = await ctx.db.query("apiKeys").withIndex("by_hash", q => q.eq("keyHash", keyHash)).first();
    if (!key || key.revokedAt !== undefined) return { ok: false as const, code: "UNAUTHENTICATED", message: "This API key is not valid. Check the key or create a new one in Settings → API." };
    const retryAfter = await consumeRateLimit(ctx, `api:${key._id}`, API_RATE_PER_MINUTE);
    if (retryAfter !== null) return { ok: false as const, code: "RATE_LIMITED", message: `Too many requests. Each key can make ${API_RATE_PER_MINUTE} requests a minute.`, retryAfter };
    if (!key.scopes.includes(scope)) return { ok: false as const, code: "FORBIDDEN", message: `This key doesn't have the ${scope} permission.` };
    const business = await ctx.db.get(key.businessId);
    if (!business) return { ok: false as const, code: "UNAUTHENTICATED", message: "This API key is not valid." };
    try {
      await requireFeature(ctx, business, "api_webhooks");
    } catch {
      return { ok: false as const, code: "PLAN_LIMIT", message: "This workspace's plan doesn't include API access." };
    }
    // Throttled so a busy integration doesn't rewrite the key on every request.
    if (Date.now() - (key.lastUsedAt ?? 0) > MINUTE) await ctx.db.patch(key._id, { lastUsedAt: Date.now() });
    return { ok: true as const, businessId: key.businessId, keyId: key._id };
  },
});

/** The operation step re-checks the key so a revocation between the two steps still wins. */
async function requireLiveKey(ctx: QueryCtx | MutationCtx, keyId: Id<"apiKeys">, businessId: Id<"businesses">) {
  const key = await ctx.db.get(keyId);
  if (!key || key.businessId !== businessId || key.revokedAt !== undefined) fail("UNAUTHENTICATED", "This API key is not valid.");
  return key;
}

const apiContactFields = {
  phone: v.string(), firstName: v.optional(v.string()), lastName: v.optional(v.string()), email: v.optional(v.string()),
  preferredService: v.optional(v.string()), tags: v.optional(v.array(v.string())), consent: v.optional(v.boolean()),
};

export const apiUpsertContact = internalMutation({
  args: { businessId: v.id("businesses"), keyId: v.id("apiKeys"), ...apiContactFields },
  returns: v.object({ id: v.id("contacts"), created: v.boolean(), unknownTags: v.array(v.string()) }),
  handler: async (ctx, args) => {
    await requireLiveKey(ctx, args.keyId, args.businessId);
    const email = args.email?.trim() || undefined;
    if (email && !EMAIL.test(email)) fail("VALIDATION", "Enter a valid email address.", { field: "email" });
    const fields = {
      ...(args.firstName?.trim() ? { firstName: args.firstName.trim().slice(0, 60) } : {}),
      ...(args.lastName?.trim() ? { lastName: args.lastName.trim().slice(0, 60) } : {}),
      ...(email ? { email: email.slice(0, 120) } : {}),
      ...(args.preferredService?.trim() ? { preferredService: args.preferredService.trim().slice(0, 80) } : {}),
    };
    const now = Date.now();
    const { contactId, created } = await upsertContactByPhone(ctx, {
      businessId: args.businessId, phone: args.phone, source: "api", actor: apiActor,
      defaults: { ...fields, ...(args.consent ? { consent: { status: "granted" as const, source: "api", capturedAt: now } } : {}) },
    });
    if (!created) {
      if (Object.keys(fields).length) await patchContact(ctx, contactId, fields, apiActor);
      const contact = (await ctx.db.get(contactId))!;
      if (args.consent && (contact.consent.status === "unknown" || contact.consent.status === "service_only")) {
        await setConsent(ctx, { contactId, status: "granted", source: "api", actor: apiActor });
      }
    }
    const unknownTags: string[] = [];
    const tagIds: Id<"tags">[] = [];
    for (const name of [...new Set((args.tags ?? []).map(tag => tag.trim()).filter(Boolean))].slice(0, 20)) {
      const tag = await ctx.db.query("tags").withIndex("by_business_name", q => q.eq("businessId", args.businessId).eq("name", name)).first();
      if (tag) tagIds.push(tag._id);
      else unknownTags.push(name);
    }
    if (tagIds.length) await setTags(ctx, { businessId: args.businessId, contactIds: [contactId], add: tagIds, actor: apiActor });
    return { id: contactId, created, unknownTags };
  },
});

async function contactFor(ctx: MutationCtx, businessId: Id<"businesses">, ref: { contactId?: string; phone?: string }): Promise<Doc<"contacts">> {
  const business = (await ctx.db.get(businessId))!;
  let contact: Doc<"contacts"> | null = null;
  if (ref.contactId) {
    const id = ctx.db.normalizeId("contacts", ref.contactId);
    contact = id ? await ctx.db.get(id) : null;
  } else if (ref.phone) {
    const normalized = normalizePhone(ref.phone, business.country);
    if (!normalized) fail("VALIDATION", "Enter a valid phone number, including the country code.", { field: "to" });
    contact = await findContactByPhone(ctx, businessId, normalized.phone);
  }
  if (!contact || contact.businessId !== businessId || contact.deletedAt !== undefined) {
    fail("NOT_FOUND", "No contact with this phone number or id. Create it with POST /api/v1/contacts first.");
  }
  return contact;
}

export const apiSendMessage = internalMutation({
  args: {
    businessId: v.id("businesses"), keyId: v.id("apiKeys"), to: v.optional(v.string()), contactId: v.optional(v.string()),
    channel: v.union(v.literal("whatsapp"), v.literal("sms"), v.literal("auto")), body: v.optional(v.string()),
    templateId: v.optional(v.string()), variables: v.optional(v.record(v.string(), v.string())),
    purpose: v.union(v.literal("marketing"), v.literal("service")),
  },
  returns: v.object({ id: v.id("messages"), channel: v.string(), status: v.literal("queued"), deferredUntil: v.optional(v.number()) }),
  handler: async (ctx, args) => {
    await requireLiveKey(ctx, args.keyId, args.businessId);
    const contact = await contactFor(ctx, args.businessId, { contactId: args.contactId, phone: args.to });
    let templateId: Id<"templates"> | undefined;
    if (args.templateId) {
      templateId = ctx.db.normalizeId("templates", args.templateId) ?? undefined;
      if (!templateId) fail("NOT_FOUND", "This template doesn't exist.", { field: "templateId" });
    }
    const result = await enqueueMessage(ctx, {
      businessId: args.businessId, contactId: contact._id, channel: args.channel, body: args.body, templateId, templateVars: args.variables,
      purpose: args.purpose, source: { type: "api" },
    });
    if (!result.ok) throw appError("SEND_BLOCKED", "This message can't be sent to this contact.", { reason: result.reason });
    return { id: result.messageId, channel: result.channelType, status: "queued" as const, deferredUntil: result.deferredUntil };
  },
});

export const apiEnrol = internalMutation({
  args: { businessId: v.id("businesses"), keyId: v.id("apiKeys"), automationId: v.string(), contactIds: v.array(v.string()), phones: v.array(v.string()) },
  returns: v.object({ started: v.number(), skipped: v.number(), notFound: v.number() }),
  handler: async (ctx, args) => {
    await requireLiveKey(ctx, args.keyId, args.businessId);
    if (args.contactIds.length + args.phones.length === 0) fail("VALIDATION", "Send contactIds or phones.", { field: "contactIds" });
    if (args.contactIds.length + args.phones.length > MAX_ENROL) fail("VALIDATION", `Enrol at most ${MAX_ENROL} contacts per request.`, { field: "contactIds" });
    const automationId = ctx.db.normalizeId("automations", args.automationId);
    const automation = automationId ? await ctx.db.get(automationId) : null;
    if (!automation || automation.businessId !== args.businessId) fail("NOT_FOUND", "This automation doesn't exist.");
    if (automation.status !== "active") fail("CONFLICT", "Activate the automation before enrolling contacts.");
    const ids = new Set<Id<"contacts">>();
    let notFound = 0;
    for (const ref of [...args.contactIds.map(contactId => ({ contactId })), ...args.phones.map(phone => ({ phone }))]) {
      try {
        ids.add((await contactFor(ctx, args.businessId, ref))._id);
      } catch {
        notFound++; // contactFor only reads, so nothing to undo
      }
    }
    let started = 0;
    for (const contactId of ids) if (await startRun(ctx, { automation, contactId })) started++;
    return { started, skipped: ids.size - started, notFound };
  },
});

export const apiEvents = internalQuery({
  args: { businessId: v.id("businesses"), keyId: v.id("apiKeys"), since: v.number(), limit: v.number(), type: v.optional(v.string()) },
  returns: v.object({ data: v.array(v.any()), next: v.union(v.number(), v.null()) }),
  handler: async (ctx, args) => {
    await requireLiveKey(ctx, args.keyId, args.businessId);
    if (args.type !== undefined && !isWebhookEvent(args.type)) fail("VALIDATION", `type must be one of: ${WEBHOOK_EVENTS.join(", ")}.`, { field: "type" });
    const limit = Math.min(Math.max(1, Math.floor(args.limit)), 100);
    const query = args.type
      ? ctx.db.query("events").withIndex("by_business_type_time", q => q.eq("businessId", args.businessId).eq("type", args.type!).gt("at", args.since))
      : ctx.db.query("events").withIndex("by_business_time", q => q.eq("businessId", args.businessId).gt("at", args.since));
    // Without a type filter, other event types are skipped; scan a bounded window.
    const rows = (await query.take(args.type ? limit : limit * 5)).filter(event => isWebhookEvent(event.type)).slice(0, limit);
    const data = await Promise.all(rows.map(event => eventPayload(ctx, event._id, event)));
    return { data, next: rows.length ? rows[rows.length - 1].at : null };
  },
});

// ---------------------------------------------------------------------------------------------
// Outbound webhook deliveries: signed, retried 5 times with backoff, auto-paused after 20 failures.

export const deliveryForAttempt = internalQuery({
  args: { deliveryId: v.id("webhookDeliveries") },
  handler: async (ctx, { deliveryId }) => {
    const delivery = await ctx.db.get(deliveryId);
    if (!delivery || delivery.status !== "pending") return null;
    const endpoint = await ctx.db.get(delivery.endpointId);
    if (!endpoint) return null;
    return { delivery, endpoint };
  },
});

export const recordAttempt = internalMutation({
  args: { deliveryId: v.id("webhookDeliveries"), ok: v.boolean(), responseStatus: v.optional(v.number()), skipped: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, { deliveryId, ok, responseStatus, skipped }) => {
    const delivery = await ctx.db.get(deliveryId);
    if (!delivery || delivery.status !== "pending") return null;
    const endpoint = await ctx.db.get(delivery.endpointId);
    const now = Date.now();
    if (skipped || !endpoint) {
      await ctx.db.patch(deliveryId, { status: "failed", lastAttemptAt: now });
      return null;
    }
    const attempts = delivery.attempts + 1;
    if (ok) {
      await ctx.db.patch(deliveryId, { status: "delivered", attempts, responseStatus, lastAttemptAt: now });
      await ctx.db.patch(endpoint._id, { failureCount: 0, status: endpoint.status === "failing" ? "active" : endpoint.status, lastDeliveryAt: now });
      return null;
    }
    const failureCount = endpoint.failureCount + 1;
    const paused = failureCount >= AUTO_PAUSE_AFTER_FAILURES && endpoint.status !== "paused";
    await ctx.db.patch(endpoint._id, { failureCount, status: paused || endpoint.status === "paused" ? "paused" : "failing" });
    if (paused) {
      await audit(ctx, { businessId: endpoint.businessId, actorType: "system", action: "webhook.auto_paused", entityType: "webhookEndpoint", entityId: endpoint._id, summary: `Paused webhook ${new URL(endpoint.url).host} after ${failureCount} failed deliveries in a row.` });
    }
    const retry = attempts < MAX_DELIVERY_ATTEMPTS && !paused && endpoint.status !== "paused";
    await ctx.db.patch(deliveryId, { status: retry ? "pending" : "failed", attempts, responseStatus, lastAttemptAt: now });
    if (retry) await ctx.scheduler.runAfter(RETRY_DELAYS_MS[attempts - 1], internal.integrations.internal.deliver, { deliveryId });
    return null;
  },
});

export const deliver = internalAction({
  args: { deliveryId: v.id("webhookDeliveries") },
  returns: v.null(),
  handler: async (ctx, { deliveryId }) => {
    const found = await ctx.runQuery(internal.integrations.internal.deliveryForAttempt, { deliveryId });
    if (!found) return null;
    const { delivery, endpoint } = found;
    if (endpoint.status === "paused") {
      await ctx.runMutation(internal.integrations.internal.recordAttempt, { deliveryId, ok: false, skipped: true });
      return null;
    }
    let ok = false;
    let responseStatus: number | undefined;
    try {
      const secret = await decryptSecret({ ciphertext: endpoint.secretCiphertext, iv: endpoint.iv }, messagingKey());
      const timestamp = Math.floor(Date.now() / 1000);
      const response = await fetch(endpoint.url, {
        method: "POST", redirect: "manual", signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS), body: delivery.payload,
        headers: {
          "Content-Type": "application/json", "User-Agent": "Culio-Webhooks/1", "X-Culio-Event": delivery.event,
          "X-Culio-Delivery": delivery._id, "X-Culio-Timestamp": String(timestamp), "X-Culio-Signature": await webhookSignature(secret, timestamp, delivery.payload),
        },
      });
      responseStatus = response.status;
      ok = response.status >= 200 && response.status < 300;
      await response.body?.cancel();
    } catch {
      // Network error, timeout or a missing encryption key: counts as a failed attempt. Never log the payload.
    }
    await ctx.runMutation(internal.integrations.internal.recordAttempt, { deliveryId, ok, responseStatus });
    return null;
  },
});

/**
 * Hourly (messaging/scheduled.ts): removes expired rate-limit rows, webhook deliveries older than
 * 30 days, and provider webhook ids older than 30 days (inbound replays that old are ignored anyway).
 */
export const cleanup = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    for (const row of await ctx.db.query("requestGuards").withIndex("by_expires", q => q.lt("expiresAt", now)).take(1000)) await ctx.db.delete(row._id);
    for (const status of ["delivered", "failed"] as const) {
      const old = await ctx.db.query("webhookDeliveries").withIndex("by_status_created", q => q.eq("status", status).lt("createdAt", now - DELIVERY_RETENTION_MS)).take(500);
      for (const row of old) await ctx.db.delete(row._id);
    }
    for (const row of await ctx.db.query("webhookEvents").withIndex("by_received", q => q.lt("receivedAt", now - DELIVERY_RETENTION_MS)).take(1000)) await ctx.db.delete(row._id);
    return null;
  },
});
