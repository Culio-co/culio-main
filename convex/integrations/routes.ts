import type { Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import type { ActionCtx } from "../_generated/server";
import { sha256Hex } from "../lib/crypto";
import { isAppError } from "../lib/errors";
import { API_BODY_LIMIT, HONEYPOT_FIELD, LEAD_BODY_LIMIT, PUBLIC_ERROR_DETAILS, httpStatusFor, type ApiScope } from "./lib";

// Spec §7.10 public HTTP endpoints, registered in convex/http.ts with `pathPrefix` routes.
// Plain functions (not Convex functions): the router wraps them in httpAction.

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" };
type Json = Record<string, unknown>;

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers } });
}

function errorResponse(code: string, message: string, extra: Json = {}, headers: Record<string, string> = {}) {
  const status = code === "INTERNAL" ? 500 : code === "BAD_REQUEST" ? 400 : code === "PAYLOAD_TOO_LARGE" ? 413 : code === "METHOD_NOT_ALLOWED" ? 405
    : code === "UNSUPPORTED_MEDIA_TYPE" ? 415 : httpStatusFor(code as Parameters<typeof httpStatusFor>[0]) ?? 400;
  const retry: Record<string, string> = typeof extra.retryAfter === "number" ? { "Retry-After": String(extra.retryAfter) } : {};
  return json(status, { error: { code, message, ...extra } }, { ...retry, ...headers });
}

/** Maps a thrown error to the JSON error shape; never echoes internal details. */
function fromError(error: unknown, headers: Record<string, string> = {}) {
  if (isAppError(error)) {
    const extra: Json = {};
    for (const key of PUBLIC_ERROR_DETAILS) if (error.data[key] !== undefined) extra[key] = error.data[key];
    return errorResponse(error.data.code, error.data.message, extra, headers);
  }
  console.error("Public endpoint failed");
  return errorResponse("INTERNAL", "Something went wrong. Please try again.", {}, headers);
}

async function readBody(request: Request, limit: number): Promise<string | Response> {
  if (Number(request.headers.get("content-length") ?? 0) > limit) return errorResponse("PAYLOAD_TOO_LARGE", "The request body is too large.");
  const text = await request.text();
  if (new TextEncoder().encode(text).length > limit) return errorResponse("PAYLOAD_TOO_LARGE", "The request body is too large.");
  return text;
}

function parseObject(text: string, contentType: string): Json | null {
  try {
    if (contentType.includes("application/x-www-form-urlencoded")) return Object.fromEntries(new URLSearchParams(text));
    const value = JSON.parse(text) as unknown;
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Json) : null;
  } catch {
    return null;
  }
}

const str = (value: unknown) => (typeof value === "string" ? value : typeof value === "number" ? String(value) : undefined);
const truthy = (value: unknown) => value === true || value === "true" || value === "on" || value === "1" || value === "yes";

/** POST /hooks/lead/<publicKey> — the website form and Zapier inbound endpoint. */
export async function handleLead(ctx: ActionCtx, request: Request): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (request.method !== "POST") return errorResponse("METHOD_NOT_ALLOWED", "Use POST.", {}, CORS);
  const publicKey = new URL(request.url).pathname.slice("/hooks/lead/".length);
  if (!/^wf_[A-Za-z0-9_-]{16,40}$/.test(publicKey)) return errorResponse("NOT_FOUND", "This form is not connected.", {}, CORS);
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json") && !contentType.includes("application/x-www-form-urlencoded")) {
    return errorResponse("UNSUPPORTED_MEDIA_TYPE", "Send JSON or a URL-encoded form.", {}, CORS);
  }
  const text = await readBody(request, LEAD_BODY_LIMIT);
  if (text instanceof Response) return new Response(text.body, { status: text.status, headers: { ...Object.fromEntries(text.headers), ...CORS } });
  const body = parseObject(text, contentType);
  if (!body) return errorResponse("BAD_REQUEST", "The request body is not valid.", {}, CORS);

  try {
    const guard = await ctx.runMutation(internal.integrations.internal.guardLead, { publicKey, bodyHash: await sha256Hex(`${publicKey}\n${text}`) });
    if (!guard.ok) return errorResponse(guard.code, guard.message, guard.retryAfter ? { retryAfter: guard.retryAfter } : {}, CORS);
    // Bots fill every field. Accept and drop so they get no signal.
    if (str(body[HONEYPOT_FIELD])?.trim()) return json(200, { ok: true }, CORS);
    const name = str(body.name) ?? [str(body.firstName) ?? str(body.first_name), str(body.lastName) ?? str(body.last_name)].filter(Boolean).join(" ");
    await ctx.runMutation(internal.integrations.internal.submitLead, {
      publicKey, name: name.slice(0, 200), phone: (str(body.phone) ?? "").slice(0, 40), email: str(body.email)?.slice(0, 200),
      message: str(body.message)?.slice(0, 4000), consent: body.consent === true || (contentType.includes("urlencoded") && truthy(body.consent)),
      source: str(body.source)?.slice(0, 100),
    });
    return json(200, { ok: true }, CORS);
  } catch (error) {
    return fromError(error, CORS);
  }
}

type ApiRoute = { scope: ApiScope; method: "GET" | "POST"; run: (ctx: ActionCtx, auth: { businessId: Id<"businesses">; keyId: Id<"apiKeys"> }, body: Json, url: URL) => Promise<Response> };

const list = (value: unknown) => (Array.isArray(value) ? value.map(str).filter((item): item is string => !!item) : []);

function route(path: string): ApiRoute | null {
  if (path === "contacts") return {
    scope: "contacts:write", method: "POST",
    run: async (ctx, auth, body) => {
      const phone = str(body.phone);
      if (!phone) return errorResponse("VALIDATION", "phone is required.", { field: "phone" });
      const result = await ctx.runMutation(internal.integrations.internal.apiUpsertContact, {
        ...auth, phone, firstName: str(body.firstName), lastName: str(body.lastName), email: str(body.email),
        preferredService: str(body.preferredService), tags: Array.isArray(body.tags) ? list(body.tags) : undefined,
        consent: typeof body.consent === "boolean" ? body.consent : undefined,
      });
      return json(result.created ? 201 : 200, result);
    },
  };
  if (path === "messages") return {
    scope: "messages:write", method: "POST",
    run: async (ctx, auth, body) => {
      const channel = str(body.channel) ?? "auto";
      if (!["whatsapp", "sms", "auto"].includes(channel)) return errorResponse("VALIDATION", "channel must be whatsapp, sms or auto.", { field: "channel" });
      const purpose = str(body.purpose) ?? "marketing";
      if (purpose !== "marketing" && purpose !== "service") return errorResponse("VALIDATION", "purpose must be marketing or service.", { field: "purpose" });
      if (!str(body.to) && !str(body.contactId)) return errorResponse("VALIDATION", "Send to (a phone number) or contactId.", { field: "to" });
      const variables = body.variables && typeof body.variables === "object" && !Array.isArray(body.variables)
        ? Object.fromEntries(Object.entries(body.variables as Json).flatMap(([key, value]) => (str(value) !== undefined ? [[key.slice(0, 40), str(value)!.slice(0, 500)]] : [])).slice(0, 20))
        : undefined;
      const result = await ctx.runMutation(internal.integrations.internal.apiSendMessage, {
        ...auth, to: str(body.to), contactId: str(body.contactId), channel: channel as "auto", body: str(body.body),
        templateId: str(body.templateId), variables, purpose,
      });
      return json(202, result);
    },
  };
  const enrol = /^automations\/([^/]+)\/enrol$/.exec(path);
  if (enrol) return {
    scope: "messages:write", method: "POST",
    run: async (ctx, auth, body) => json(200, await ctx.runMutation(internal.integrations.internal.apiEnrol, {
      ...auth, automationId: decodeURIComponent(enrol[1]).slice(0, 64), contactIds: list(body.contactIds), phones: list(body.phones),
    })),
  };
  if (path === "events") return {
    scope: "events:read", method: "GET",
    run: async (ctx, auth, _body, url) => {
      const since = Number(url.searchParams.get("since") ?? 0);
      const limit = Number(url.searchParams.get("limit") ?? 50);
      if (!Number.isFinite(since) || !Number.isFinite(limit)) return errorResponse("VALIDATION", "since and limit must be numbers.", { field: "since" });
      return json(200, await ctx.runQuery(internal.integrations.internal.apiEvents, { ...auth, since, limit, type: url.searchParams.get("type") ?? undefined }));
    },
  };
  return null;
}

/** /api/v1/* — Bearer API keys, JSON in and out, errors use the §5.9 codes. */
export async function handleApi(ctx: ActionCtx, request: Request): Promise<Response> {
  const url = new URL(request.url);
  const found = route(url.pathname.slice("/api/v1/".length).replace(/\/$/, ""));
  if (!found) return errorResponse("NOT_FOUND", "Unknown endpoint. See Settings → API for the available endpoints.");
  if (request.method !== found.method) return errorResponse("METHOD_NOT_ALLOWED", `Use ${found.method}.`, {}, { Allow: found.method });
  const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token || !token.startsWith("ck_live_")) return errorResponse("UNAUTHENTICATED", "Send your API key as: Authorization: Bearer ck_live_…");

  let body: Json = {};
  if (found.method === "POST") {
    if (!(request.headers.get("content-type") ?? "").includes("application/json")) return errorResponse("UNSUPPORTED_MEDIA_TYPE", "Send JSON with Content-Type: application/json.");
    const text = await readBody(request, API_BODY_LIMIT);
    if (text instanceof Response) return text;
    const parsed = parseObject(text, "application/json");
    if (!parsed) return errorResponse("BAD_REQUEST", "The request body is not valid JSON.");
    body = parsed;
  }
  try {
    const auth = await ctx.runMutation(internal.integrations.internal.authorizeApiRequest, { keyHash: await sha256Hex(token), scope: found.scope });
    if (!auth.ok) return errorResponse(auth.code, auth.message, auth.retryAfter ? { retryAfter: auth.retryAfter } : {});
    return await found.run(ctx, { businessId: auth.businessId, keyId: auth.keyId! }, body, url);
  } catch (error) {
    return fromError(error);
  }
}
