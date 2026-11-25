import { httpRouter } from "convex/server";
import { authComponent, createAuth } from "./auth";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { isLoopbackSite, parseCheckoutReference } from "./lib/checkoutReturn";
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

// Dashboard routes (docs/dashboard-technical-spec.md §6) are registered below as their tasks land:
//   /whatsapp/webhook (GET verify, POST)  A4.1
//   /sms/webhook/<provider>               A4.3
//   /hooks/lead/<publicKey>               A3.6
//   /api/v1/*                             A3.6
// The router has no path parameters: register `pathPrefix` routes and parse the suffix in the
// handler. Verify signatures on the raw body, reject bodies over 256 KB (as /bachs/webhook does)
// and make every handler idempotent.

export default http;
