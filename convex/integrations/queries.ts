import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { query } from "../_generated/server";
import { requireMember, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { getEntitlements } from "../plans/lib";
import { API_SCOPES, HONEYPOT_FIELD, INTEGRATION_CARDS, MAX_WEBHOOK_ENDPOINTS, WEBHOOK_EVENTS } from "./lib";

// Spec §7.10. Cards are readable by any member; setup details need `integrations.manage`.
// Secrets (API key hashes, webhook secrets) are never returned.

const siteUrl = () => process.env.CONVEX_SITE_URL?.replace(/\/$/, "") ?? null;

export const cards = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    const { user, business } = await requireMember(ctx, businessId);
    const { features } = await getEntitlements(ctx, business);
    const rows = await ctx.db.query("integrations").withIndex("by_business_key", q => q.eq("businessId", businessId)).take(50);
    const endpoints = await ctx.db.query("webhookEndpoints").withIndex("by_business", q => q.eq("businessId", businessId)).take(MAX_WEBHOOK_ENDPOINTS);
    const links = await ctx.db.query("captureLinks").withIndex("by_business", q => q.eq("businessId", businessId)).take(500);
    const liveLinks = (kind: string) => links.filter(link => link.kind === kind && link.archivedAt === undefined).length;
    return INTEGRATION_CARDS.map(card => {
      const row = rows.find(item => item.key === card.key);
      const config = (row?.config ?? {}) as { interestedUserIds?: string[] };
      let status: "connected" | "not_connected" | "needs_action" = row?.status ?? "not_connected";
      let detail: string | undefined;
      if (card.key === "instagram" || card.key === "google_business") {
        const count = liveLinks(card.key);
        status = count > 0 ? "connected" : "not_connected";
        if (count) detail = `${count} tracked ${count === 1 ? "link" : "links"}`;
      }
      if (card.key === "zapier_webhook") {
        status = endpoints.length === 0 ? "not_connected" : endpoints.some(endpoint => endpoint.status !== "active") ? "needs_action" : "connected";
        if (endpoints.length) detail = `${endpoints.length} ${endpoints.length === 1 ? "endpoint" : "endpoints"}`;
      }
      return {
        ...card, status, detail, lastActivityAt: row?.lastActivityAt,
        locked: card.feature !== undefined && !features[card.feature],
        interested: !!config.interestedUserIds?.includes(user._id),
      };
    });
  },
});

export const websiteForm = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    const { business } = await requirePermission(ctx, businessId, "integrations.manage");
    const { features } = await getEntitlements(ctx, business);
    const row = await ctx.db.query("integrations").withIndex("by_business_key", q => q.eq("businessId", businessId).eq("key", "website_form")).first();
    const site = siteUrl();
    const connected = row?.status === "connected" && !!row.publicKey;
    return {
      connected, locked: !features.integrations, lastActivityAt: row?.lastActivityAt, connectedAt: row?.connectedAt,
      endpoint: connected && site ? `${site}/hooks/lead/${row!.publicKey}` : null, honeypotField: HONEYPOT_FIELD,
    };
  },
});

export const apiSettings = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    const { business } = await requirePermission(ctx, businessId, "integrations.manage");
    const { features } = await getEntitlements(ctx, business);
    const keys = await ctx.db.query("apiKeys").withIndex("by_business", q => q.eq("businessId", businessId)).order("desc").take(100);
    const endpoints = await ctx.db.query("webhookEndpoints").withIndex("by_business", q => q.eq("businessId", businessId)).take(MAX_WEBHOOK_ENDPOINTS);
    const site = siteUrl();
    return {
      locked: !features.api_webhooks, baseUrl: site ? `${site}/api/v1` : null, scopes: API_SCOPES, events: WEBHOOK_EVENTS,
      keys: keys.map(key => ({ _id: key._id, name: key.name, prefix: key.prefix, scopes: key.scopes, createdAt: key.createdAt, lastUsedAt: key.lastUsedAt, revokedAt: key.revokedAt })),
      endpoints: endpoints.map(endpoint => ({
        _id: endpoint._id, url: endpoint.url, events: endpoint.events, status: endpoint.status, failureCount: endpoint.failureCount,
        lastDeliveryAt: endpoint.lastDeliveryAt, createdAt: endpoint.createdAt,
      })),
    };
  },
});

export const deliveries = query({
  args: { businessId: v.id("businesses"), endpointId: v.id("webhookEndpoints"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { businessId, endpointId, paginationOpts }) => {
    await requirePermission(ctx, businessId, "integrations.manage");
    const endpoint = await ctx.db.get(endpointId);
    if (!endpoint || endpoint.businessId !== businessId) fail("NOT_FOUND", "This webhook no longer exists.");
    const page = await ctx.db.query("webhookDeliveries").withIndex("by_endpoint", q => q.eq("endpointId", endpointId)).order("desc").paginate(paginationOpts);
    return {
      ...page,
      page: page.page.map(delivery => ({
        _id: delivery._id, event: delivery.event, status: delivery.status, attempts: delivery.attempts, responseStatus: delivery.responseStatus,
        lastAttemptAt: delivery.lastAttemptAt, createdAt: delivery.createdAt, payload: delivery.payload,
      })),
    };
  },
});
