import { httpRouter } from "convex/server";
import { authComponent, createAuth } from "./auth";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { isLoopbackSite, parseCheckoutReference } from "./lib/checkoutReturn";
import { verifySubscription } from "./messaging/providers/metaCloud";
import { handleApi, handleLead } from "./integrations/routes";
const http = httpRouter();
authComponent.registerRoutes(http, createAuth);
http.route({ path: "/bachs/return", method: "GET", handler: httpAction(async (_ctx, request) => {
    const site = process.env.SITE_URL ? new URL(process.env.SITE_URL) : null;
    if (process.env.BACHS_ENVIRONMENT !== "sandbox" || !site || !isLoopbackSite(site)) {
        return new Response("Not found", { status: 404 });
    }
    const destination = new URL("/billing/return", site);
    const params = new URL(request.url).searchParams;
    for (const key of ["attempt", "checkout_id"]) {
        const reference = parseCheckoutReference(params.get(key));
        if (reference) destination.searchParams.set(key, reference);
    }
    return new Response(null, {
        status: 303,
        headers: { Location: destination.href, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
    });
}) });
http.route({ path: "/bachs/webhook", method: "POST", handler: httpAction(async (ctx, request) => {
    if (Number(request.headers.get("content-length") ?? 0) > 262144) return new Response("Payload too large", { status: 413 });
    const body = await request.text();
    if (body.length > 262144) return new Response("Payload too large", { status: 413 });
    const headers: Record<string, string> = {};
    request.headers.forEach((value, name) => { headers[name] = value; });
    try {
        const result = await ctx.runAction(internal.bachs.processWebhook, { body, headers });
        return new Response(result.status === 200 ? "OK" : "Webhook rejected", { status: result.status });
    } catch {
        // Returning 5xx asks Bachs to retry; never log the signed billing payload.
        console.error("Bachs webhook processing failed");
        return new Response("Please retry", { status: 500 });
    }
}) });

// Dashboard routes (docs/dashboard-technical-spec.md §6). Still to come: /sms/webhook/<provider>
// (A4.3, needs decision D2). Use `pathPrefix` routes
// and parse the suffix in the handler; verify signatures on the raw body, reject bodies over 256 KB
// and make every handler idempotent.

const WEBHOOK_BODY_LIMIT = 262144;

// Meta WhatsApp Cloud API subscription handshake (META_WEBHOOK_VERIFY_TOKEN).
http.route({ path: "/whatsapp/webhook", method: "GET", handler: httpAction(async (_ctx, request) => {
    const challenge = verifySubscription(new URL(request.url).searchParams);
    if (challenge === null) return new Response("Forbidden", { status: 403 });
    return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
}) });

// Meta WhatsApp Cloud API events, signed with META_APP_SECRET (X-Hub-Signature-256).
http.route({ path: "/whatsapp/webhook", method: "POST", handler: httpAction(async (ctx, request) => {
    if (Number(request.headers.get("content-length") ?? 0) > WEBHOOK_BODY_LIMIT) return new Response("Payload too large", { status: 413 });
    const rawBody = await request.text();
    if (rawBody.length > WEBHOOK_BODY_LIMIT) return new Response("Payload too large", { status: 413 });
    const headers: Record<string, string> = {};
    request.headers.forEach((value, name) => { headers[name] = value; });
    try {
        const result = await ctx.runAction(internal.messaging.webhooks.processMetaWebhook, { headers, rawBody });
        return new Response(result.status === 200 ? "OK" : "Unauthorized", { status: result.status });
    } catch {
        // Returning 5xx asks Meta to retry; events are idempotent. Never log the payload.
        console.error("WhatsApp webhook processing failed");
        return new Response("Please retry", { status: 500 });
    }
}) });

// Website form and Zapier inbound leads (§7.10): CORS for browsers, 16 KB, 30/min per form, replay check.
for (const method of ["POST", "OPTIONS"] as const) {
    http.route({ pathPrefix: "/hooks/lead/", method, handler: httpAction(handleLead) });
}

// Public API (§7.10): Bearer keys with scopes, 60 requests/min per key.
for (const method of ["GET", "POST"] as const) {
    http.route({ pathPrefix: "/api/v1/", method, handler: httpAction(handleApi) });
}

export default http;
