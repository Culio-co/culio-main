import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import { mutation, type MutationCtx } from "../_generated/server";
import { audit, requireMember, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { randomToken } from "../lib/ids";
import { requireFeature } from "../plans/lib";
import { integrationCard, isWebhookEvent, validateWebhookUrl } from "./lib";

// Spec §7.10. `integrations.manage` (owner, admin) unless stated. Secrets are created in actions.ts.

async function loadEndpoint(ctx: MutationCtx, businessId: Id<"businesses">, endpointId: Id<"webhookEndpoints">) {
  const endpoint = await ctx.db.get(endpointId);
  if (!endpoint || endpoint.businessId !== businessId) fail("NOT_FOUND", "This webhook no longer exists.");
  return endpoint;
}

async function websiteFormRow(ctx: MutationCtx, businessId: Id<"businesses">) {
  return ctx.db.query("integrations").withIndex("by_business_key", q => q.eq("businessId", businessId).eq("key", "website_form")).first();
}

/** Connects the website form (or issues a new public key, which stops the old snippet). */
export const connectWebsiteForm = mutation({
  args: { businessId: v.id("businesses"), rotate: v.optional(v.boolean()) },
  returns: v.string(),
  handler: async (ctx, { businessId, rotate }) => {
    const { user, business } = await requirePermission(ctx, businessId, "integrations.manage");
    await requireFeature(ctx, business, "integrations");
    const row = await websiteFormRow(ctx, businessId);
    if (row?.status === "connected" && row.publicKey && !rotate) return row.publicKey;
    // Public (it is embedded in the business's website), but unguessable so forms can't be enumerated.
    const publicKey = `wf_${randomToken(18)}`;
    const now = Date.now();
    if (row) await ctx.db.patch(row._id, { status: "connected", publicKey, connectedBy: user._id, connectedAt: now });
    else await ctx.db.insert("integrations", { businessId, key: "website_form", status: "connected", publicKey, config: {}, connectedBy: user._id, connectedAt: now });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: rotate ? "integration.key_rotated" : "integration.connected", entityType: "integration", entityId: "website_form", summary: rotate ? "Issued a new website form key." : "Connected the website form." });
    return publicKey;
  },
});

export const disconnectWebsiteForm = mutation({
  args: { businessId: v.id("businesses") },
  returns: v.null(),
  handler: async (ctx, { businessId }) => {
    const { user } = await requirePermission(ctx, businessId, "integrations.manage");
    const row = await websiteFormRow(ctx, businessId);
    if (!row || row.status !== "connected") return null;
    await ctx.db.patch(row._id, { status: "not_connected", publicKey: undefined });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "integration.disconnected", entityType: "integration", entityId: "website_form", summary: "Disconnected the website form." });
    return null;
  },
});

/** "Notify me" on a Coming soon card (any member): records interest in `integrations.config`. */
export const notifyMe = mutation({
  args: { businessId: v.id("businesses"), key: v.string(), interested: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { businessId, key, interested }) => {
    const { user } = await requireMember(ctx, businessId);
    if (!integrationCard(key)?.comingSoon) fail("VALIDATION", "This integration is already available.", { field: "key" });
    const row = await ctx.db.query("integrations").withIndex("by_business_key", q => q.eq("businessId", businessId).eq("key", key)).first();
    const current = ((row?.config ?? {}) as { interestedUserIds?: string[] }).interestedUserIds ?? [];
    const interestedUserIds = interested ? [...new Set([...current, user._id])] : current.filter(id => id !== user._id);
    if (row) await ctx.db.patch(row._id, { config: { ...(row.config ?? {}), interestedUserIds, interestedAt: Date.now() } });
    else await ctx.db.insert("integrations", { businessId, key, status: "not_connected", config: { interestedUserIds, interestedAt: Date.now() } });
    return null;
  },
});

/** Revoked keys fail on their next request. */
export const revokeApiKey = mutation({
  args: { businessId: v.id("businesses"), keyId: v.id("apiKeys") },
  returns: v.null(),
  handler: async (ctx, { businessId, keyId }) => {
    const { user } = await requirePermission(ctx, businessId, "integrations.manage");
    const key = await ctx.db.get(keyId);
    if (!key || key.businessId !== businessId) fail("NOT_FOUND", "This API key no longer exists.");
    if (key.revokedAt !== undefined) return null;
    await ctx.db.patch(keyId, { revokedAt: Date.now() });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "api_key.revoked", entityType: "apiKey", entityId: keyId, summary: `Revoked API key “${key.name}” (${key.prefix}…).` });
    return null;
  },
});

export const updateWebhookEndpoint = mutation({
  args: { businessId: v.id("businesses"), endpointId: v.id("webhookEndpoints"), url: v.optional(v.string()), events: v.optional(v.array(v.string())) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user, business } = await requirePermission(ctx, args.businessId, "integrations.manage");
    await requireFeature(ctx, business, "api_webhooks");
    const endpoint = await loadEndpoint(ctx, args.businessId, args.endpointId);
    const events = args.events === undefined ? endpoint.events : [...new Set(args.events)];
    if (events.length === 0 || events.some(event => !isWebhookEvent(event))) fail("VALIDATION", "Choose at least one event.", { field: "events" });
    const url = args.url === undefined ? endpoint.url : validateWebhookUrl(args.url);
    await ctx.db.patch(endpoint._id, { url, events });
    await audit(ctx, { businessId: args.businessId, actorType: "user", actorUserId: user._id, action: "webhook.updated", entityType: "webhookEndpoint", entityId: endpoint._id, summary: `Updated webhook ${new URL(url).host}.`, metadata: { events } });
    return null;
  },
});

/** Pause, or resume (which clears the failure count). */
export const setWebhookStatus = mutation({
  args: { businessId: v.id("businesses"), endpointId: v.id("webhookEndpoints"), paused: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { businessId, endpointId, paused }) => {
    const { user, business } = await requirePermission(ctx, businessId, "integrations.manage");
    if (!paused) await requireFeature(ctx, business, "api_webhooks");
    const endpoint = await loadEndpoint(ctx, businessId, endpointId);
    await ctx.db.patch(endpoint._id, paused ? { status: "paused" } : { status: "active", failureCount: 0 });
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: paused ? "webhook.paused" : "webhook.resumed", entityType: "webhookEndpoint", entityId: endpoint._id, summary: `${paused ? "Paused" : "Resumed"} webhook ${new URL(endpoint.url).host}.` });
    return null;
  },
});

export const deleteWebhookEndpoint = mutation({
  args: { businessId: v.id("businesses"), endpointId: v.id("webhookEndpoints") },
  returns: v.null(),
  handler: async (ctx, { businessId, endpointId }) => {
    const { user } = await requirePermission(ctx, businessId, "integrations.manage");
    const endpoint = await loadEndpoint(ctx, businessId, endpointId);
    for (const delivery of await ctx.db.query("webhookDeliveries").withIndex("by_endpoint", q => q.eq("endpointId", endpointId)).take(1000)) await ctx.db.delete(delivery._id);
    await ctx.db.delete(endpoint._id);
    await audit(ctx, { businessId, actorType: "user", actorUserId: user._id, action: "webhook.deleted", entityType: "webhookEndpoint", entityId: endpoint._id, summary: `Deleted webhook ${new URL(endpoint.url).host}.` });
    return null;
  },
});

/** Sends a signed `test` event to the endpoint (shows in the delivery log). */
export const sendTestEvent = mutation({
  args: { businessId: v.id("businesses"), endpointId: v.id("webhookEndpoints") },
  returns: v.id("webhookDeliveries"),
  handler: async (ctx, { businessId, endpointId }) => {
    const { business } = await requirePermission(ctx, businessId, "integrations.manage");
    await requireFeature(ctx, business, "api_webhooks");
    const endpoint = await loadEndpoint(ctx, businessId, endpointId);
    if (endpoint.status === "paused") fail("CONFLICT", "Resume the webhook before sending a test.");
    const now = Date.now();
    const payload = JSON.stringify({ id: `test_${now}`, type: "test", createdAt: new Date(now).toISOString(), data: { summary: `Test event from ${business.name}.` } });
    const deliveryId = await ctx.db.insert("webhookDeliveries", { endpointId, businessId, event: "test", payload, status: "pending", attempts: 0, createdAt: now });
    await ctx.scheduler.runAfter(0, internal.integrations.internal.deliver, { deliveryId });
    return deliveryId;
  },
});

