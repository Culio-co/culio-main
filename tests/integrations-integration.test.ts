// A3.6 integrations: website form endpoint, API keys and /api/v1, outbound webhooks (spec §7.10).
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { bytesToBase64, sha256Hex } from "../convex/lib/crypto";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex, type TestConvex } from "./helpers/workspace";

const KEY = bytesToBase64(new Uint8Array(32).map((_, index) => index + 7));
const SITE = "https://happy-otter-123.convex.site";

function usePlan(plan: "trial" | "pro") {
  if (plan === "trial") {
    vi.stubEnv("CULIO_DEV_PLAN", "");
    return;
  }
  vi.stubEnv("BILLING_DEV_CONTROLS", "true");
  vi.stubEnv("BACHS_ENVIRONMENT", "sandbox");
  vi.stubEnv("CONVEX_CLOUD_URL", "https://tremendous-corgi-22.convex.cloud");
  vi.stubEnv("CULIO_DEV_PLAN", plan);
}

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse("2026-11-25T12:00:00Z") });
  vi.stubEnv("MESSAGING_ENCRYPTION_KEY", KEY);
  vi.stubEnv("CONVEX_SITE_URL", SITE);
  vi.stubEnv("SITE_URL", "https://culio.test");
  usePlan("pro");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function setup() {
  const t = setupConvex();
  const owner = await createUser(t, "owner@example.com");
  const ws = await createWorkspace(t, owner);
  return { t, owner, ...ws };
}

const post = (t: TestConvex, path: string, body: unknown, headers: Record<string, string> = {}) =>
  t.fetch(path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
const lead = (overrides: Record<string, unknown> = {}) => ({ name: "Ama Mensah", phone: "0241234567", email: "ama@example.com", message: "Do you do braids on Saturdays?", consent: true, ...overrides });

describe("permissions and plans", () => {
  test("members read cards; setup needs integrations.manage and the plan feature", async () => {
    const { t, owner, businessId } = await setup();
    const stranger = await createUser(t, "stranger@example.com");
    const marketer = await createUser(t, "marketer@example.com");
    await addMember(t, businessId, marketer, "marketer");

    await expectAppError(stranger.as.query(api.integrations.queries.cards, { businessId }), "NOT_FOUND");
    const cards = await marketer.as.query(api.integrations.queries.cards, { businessId });
    expect(cards.map(card => card.key)).toEqual(["website_form", "instagram", "google_business", "meta_ads", "csv_import", "zapier_webhook", "booking", "pos", "shopify", "calendar", "hubspot", "stripe"]);
    expect(cards.find(card => card.key === "website_form")).toMatchObject({ status: "not_connected", locked: false });

    await expectAppError(marketer.as.query(api.integrations.queries.apiSettings, { businessId }), "FORBIDDEN");
    await expectAppError(marketer.as.mutation(api.integrations.mutations.connectWebsiteForm, { businessId }), "FORBIDDEN");
    await expectAppError(marketer.as.action(api.integrations.actions.createApiKey, { businessId, name: "Zapier", scopes: ["contacts:write"] }), "FORBIDDEN");

    // "Notify me" is open to any member and only for Coming soon cards.
    await marketer.as.mutation(api.integrations.mutations.notifyMe, { businessId, key: "shopify", interested: true });
    expect((await marketer.as.query(api.integrations.queries.cards, { businessId })).find(card => card.key === "shopify")?.interested).toBe(true);
    await expectAppError(marketer.as.mutation(api.integrations.mutations.notifyMe, { businessId, key: "website_form", interested: true }), "VALIDATION");

    usePlan("trial");
    expect((await owner.as.query(api.integrations.queries.cards, { businessId })).find(card => card.key === "zapier_webhook")?.locked).toBe(true);
    await expectAppError(owner.as.mutation(api.integrations.mutations.connectWebsiteForm, { businessId }), "PLAN_LIMIT");
    await expectAppError(owner.as.action(api.integrations.actions.createApiKey, { businessId, name: "Zapier", scopes: ["contacts:write"] }), "PLAN_LIMIT");
  });
});

describe("website form", () => {
  test("a submission creates a lead with a system line, consent and an enquiry; replays and bad input are rejected", async () => {
    const { t, owner, businessId } = await setup();
    const publicKey = await owner.as.mutation(api.integrations.mutations.connectWebsiteForm, { businessId });
    expect(publicKey).toMatch(/^wf_[A-Za-z0-9_-]{24}$/);
    expect(await owner.as.mutation(api.integrations.mutations.connectWebsiteForm, { businessId })).toBe(publicKey);
    expect((await owner.as.query(api.integrations.queries.websiteForm, { businessId })).endpoint).toBe(`${SITE}/hooks/lead/${publicKey}`);
    const path = `/hooks/lead/${publicKey}`;

    const preflight = await t.fetch(path, { method: "OPTIONS" });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe("*");

    const response = await post(t, path, lead());
    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    const contact = await t.run(ctx => ctx.db.query("contacts").first());
    expect(contact).toMatchObject({ phone: "+233241234567", firstName: "Ama", lastName: "Mensah", email: "ama@example.com", source: "website", sourceDetail: "website_form", consent: { status: "granted", source: "website_form" } });
    const conversation = await t.run(ctx => ctx.db.query("conversations").first());
    expect(conversation).toMatchObject({ contactId: contact!._id, needsReply: true, unreadCount: 1, lastMessageDirection: "internal" });
    const [line] = await t.run(ctx => ctx.db.query("messages").collect());
    expect(line).toMatchObject({ kind: "system", direction: "internal", status: "note" });
    expect(line.body).toContain("Message: Do you do braids on Saturdays?");
    const events = await t.run(ctx => ctx.db.query("events").collect());
    expect(events.map(event => event.type).sort()).toEqual(["contact.created", "enquiry.created"]);
    expect((await owner.as.query(api.integrations.queries.cards, { businessId })).find(card => card.key === "website_form")).toMatchObject({ status: "connected", lastActivityAt: expect.any(Number) });

    // The same body again is a replay.
    expect((await post(t, path, lead())).status).toBe(409);
    // A second submission from the same phone keeps one contact and adds another line.
    expect((await post(t, path, lead({ message: "Also nails?", consent: false }))).status).toBe(200);
    expect(await t.run(ctx => ctx.db.query("contacts").collect())).toHaveLength(1);
    expect(await t.run(ctx => ctx.db.query("messages").collect())).toHaveLength(2);

    // Honeypot: accepted and dropped.
    expect((await post(t, path, lead({ phone: "0247777777", company_website: "http://spam" }))).status).toBe(200);
    expect(await t.run(ctx => ctx.db.query("contacts").collect())).toHaveLength(1);

    const invalid = await post(t, path, lead({ phone: "12" }));
    expect(invalid.status).toBe(422);
    expect(await invalid.json()).toEqual({ error: { code: "VALIDATION", message: expect.any(String), field: "phone" } });
    const oversized = await post(t, path, lead({ message: "x".repeat(17_000) }));
    expect(oversized.status).toBe(413);
    expect(oversized.headers.get("access-control-allow-origin")).toBe("*");
    expect((await post(t, path, "{not json")).status).toBe(400);
    expect((await post(t, "/hooks/lead/wf_doesnotexistdoesnotexist", lead())).status).toBe(404);
    expect((await post(t, "/hooks/lead/../../api", lead())).status).toBe(404);

    // URL-encoded forms work too; consent "on" from a checkbox counts.
    const form = await t.fetch(path, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "name=Kofi&phone=0201112222&consent=on" });
    expect(form.status).toBe(200);
    expect(await t.run(ctx => ctx.db.query("contacts").withIndex("by_business_phone", q => q.eq("businessId", businessId).eq("phone", "+233201112222")).first())).toMatchObject({ firstName: "Kofi", consent: { status: "granted" } });

    await owner.as.mutation(api.integrations.mutations.disconnectWebsiteForm, { businessId });
    expect((await post(t, path, lead({ phone: "0203334444" }))).status).toBe(404);
  });

  test("30 submissions a minute per form, then 429 with Retry-After", async () => {
    const { t, owner, businessId } = await setup();
    const publicKey = await owner.as.mutation(api.integrations.mutations.connectWebsiteForm, { businessId });
    for (let index = 0; index < 30; index++) {
      expect((await post(t, `/hooks/lead/${publicKey}`, lead({ phone: `02400000${String(index).padStart(2, "0")}` }))).status).toBe(200);
    }
    const limited = await post(t, `/hooks/lead/${publicKey}`, lead({ phone: "0249999999" }));
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    vi.advanceTimersByTime(60_000);
    expect((await post(t, `/hooks/lead/${publicKey}`, lead({ phone: "0249999999" }))).status).toBe(200);
  });
});

describe("API keys and /api/v1", () => {
  async function withKey(scopes = ["contacts:write", "messages:write", "events:read"]) {
    const ws = await setup();
    const created = await ws.owner.as.action(api.integrations.actions.createApiKey, { businessId: ws.businessId, name: "Zapier", scopes });
    return { ...ws, ...created, auth: { Authorization: `Bearer ${created.key}` } };
  }

  test("keys are shown once and stored hashed", async () => {
    const { t, owner, businessId, key, prefix, keyId } = await withKey();
    expect(key).toMatch(/^ck_live_[A-Za-z0-9_-]{43}$/);
    expect(prefix).toBe(key.slice(0, 16));
    const stored = await t.run(ctx => ctx.db.get(keyId));
    expect(stored).toMatchObject({ prefix, keyHash: await sha256Hex(key) });
    expect(JSON.stringify(stored)).not.toContain(key);
    const settings = await owner.as.query(api.integrations.queries.apiSettings, { businessId });
    expect(settings.baseUrl).toBe(`${SITE}/api/v1`);
    expect(JSON.stringify(settings)).not.toContain("keyHash");
    await expectAppError(owner.as.action(api.integrations.actions.createApiKey, { businessId, name: "x", scopes: ["admin"] }), "VALIDATION");
  });

  test("contacts upsert, scopes, revocation and errors", async () => {
    const { t, owner, businessId, keyId, auth } = await withKey(["contacts:write"]);
    await t.run(ctx => ctx.db.insert("tags", { businessId, name: "VIP", color: "gold", contactCount: 0, createdAt: 0 }));

    expect((await post(t, "/api/v1/contacts", { phone: "0241234567" })).status).toBe(401);
    expect((await post(t, "/api/v1/contacts", { phone: "0241234567" }, { Authorization: "Bearer ck_live_wrong" })).status).toBe(401);

    const created = await post(t, "/api/v1/contacts", { phone: "0241234567", firstName: "Ama", tags: ["VIP", "Unknown"], consent: true }, auth);
    expect(created.status).toBe(201);
    const body = await created.json();
    expect(body).toMatchObject({ created: true, unknownTags: ["Unknown"] });
    expect(await t.run(ctx => ctx.db.get(body.id as Id<"contacts">))).toMatchObject({ firstName: "Ama", source: "api", consent: { status: "granted" }, tagIds: [expect.any(String)] });
    const updated = await post(t, "/api/v1/contacts", { phone: "+233241234567", lastName: "Mensah" }, auth);
    expect(updated.status).toBe(200);
    expect(await t.run(ctx => ctx.db.get(body.id as Id<"contacts">))).toMatchObject({ firstName: "Ama", lastName: "Mensah" });

    const invalid = await post(t, "/api/v1/contacts", { phone: "12" }, auth);
    expect(invalid.status).toBe(422);
    expect((await invalid.json()).error).toMatchObject({ code: "VALIDATION", field: "phone" });
    expect((await post(t, "/api/v1/messages", { to: "0241234567", body: "Hi" }, auth)).status).toBe(403);
    expect((await t.fetch("/api/v1/contacts", { method: "GET", headers: auth })).status).toBe(405);
    expect((await post(t, "/api/v1/nope", {}, auth)).status).toBe(404);

    await owner.as.mutation(api.integrations.mutations.revokeApiKey, { businessId, keyId });
    expect((await post(t, "/api/v1/contacts", { phone: "0241234567" }, auth)).status).toBe(401);

    usePlan("trial");
    const second = await withKey(["contacts:write"]).catch(() => null);
    expect(second).toBeNull(); // a trial workspace can't create keys
  });

  test("a key loses access when the plan no longer includes the API", async () => {
    const { t, auth } = await withKey(["contacts:write"]);
    usePlan("trial");
    const response = await post(t, "/api/v1/contacts", { phone: "0241234567" }, auth);
    expect(response.status).toBe(402);
    expect((await response.json()).error.code).toBe("PLAN_LIMIT");
  });

  test("60 requests a minute per key", async () => {
    const { t, auth } = await withKey(["events:read"]);
    for (let index = 0; index < 60; index++) expect((await t.fetch("/api/v1/events", { headers: auth })).status).toBe(200);
    const limited = await t.fetch("/api/v1/events", { headers: auth });
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
    expect((await limited.json()).error).toMatchObject({ code: "RATE_LIMITED", retryAfter: expect.any(Number) });
  });

  test("messages go through enqueueMessage with the full sendability rules; enrol and events", async () => {
    const { t, auth } = await withKey();
    await post(t, "/api/v1/contacts", { phone: "0241234567", firstName: "Ama", consent: true }, auth);

    const missing = await post(t, "/api/v1/messages", { to: "0209999999", body: "Hi" }, auth);
    expect(missing.status).toBe(404);
    // Marketing on WhatsApp outside the 24-hour window needs an approved template.
    const blocked = await post(t, "/api/v1/messages", { to: "0241234567", channel: "whatsapp", body: "Hi {{first_name}}" }, auth);
    expect(blocked.status).toBe(422);
    expect((await blocked.json()).error).toMatchObject({ code: "SEND_BLOCKED", reason: expect.any(String) });

    const sms = await post(t, "/api/v1/messages", { to: "0241234567", channel: "sms", purpose: "service", body: "Your order is ready, {{first_name}}." }, auth);
    const sent = await sms.json();
    expect(sms.status, JSON.stringify(sent)).toBe(202);
    expect(sent).toMatchObject({ channel: "sms", status: "queued" });
    expect(await t.run(ctx => ctx.db.get(sent.id as Id<"messages">))).toMatchObject({ sourceType: "api", body: "Your order is ready, Ama.", purpose: "service" });

    expect((await post(t, "/api/v1/automations/nope/enrol", { phones: ["0241234567"] }, auth)).status).toBe(404);

    const events = await t.fetch("/api/v1/events?type=contact.created", { headers: auth });
    expect(events.status).toBe(200);
    const page = await events.json();
    expect(page.data).toHaveLength(1);
    expect(page.data[0]).toMatchObject({ type: "contact.created", data: { contact: { phone: "+233241234567", firstName: "Ama" } } });
    expect((await t.fetch("/api/v1/events?type=message.sent", { headers: auth })).status).toBe(422);
  });
});

describe("outbound webhooks", () => {
  async function withEndpoint() {
    const ws = await setup();
    const { endpointId, secret } = await ws.owner.as.action(api.integrations.actions.createWebhookEndpoint, {
      businessId: ws.businessId, url: "https://hooks.example.com/culio", events: ["contact.created", "enquiry.created"],
    });
    return { ...ws, endpointId, secret };
  }
  const createContact = (t: TestConvex, owner: Awaited<ReturnType<typeof setup>>["owner"], businessId: Id<"businesses">, phone = "0241234567") =>
    owner.as.mutation(api.integrations.mutations.connectWebsiteForm, { businessId }).then(key => post(t, `/hooks/lead/${key}`, lead({ phone, message: phone })));

  test("URLs must be public HTTPS and events known", async () => {
    const { owner, businessId } = await setup();
    for (const url of ["http://hooks.example.com", "https://localhost/x", "https://10.0.0.8/x", "https://192.168.1.2", "https://user:pw@hooks.example.com", "https://intranet", "not a url"]) {
      await expectAppError(owner.as.action(api.integrations.actions.createWebhookEndpoint, { businessId, url, events: ["contact.created"] }), "VALIDATION");
    }
    await expectAppError(owner.as.action(api.integrations.actions.createWebhookEndpoint, { businessId, url: "https://hooks.example.com", events: ["message.sent"] }), "VALIDATION");
  });

  test("deliveries are signed with the documented recipe and logged", async () => {
    const { t, owner, businessId, endpointId, secret } = await withEndpoint();
    expect(secret).toMatch(/^whsec_/);
    const stored = await t.run(ctx => ctx.db.get(endpointId));
    expect(JSON.stringify(stored)).not.toContain(secret);

    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await createContact(t, owner, businessId);
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(fetchMock).toHaveBeenCalledTimes(2); // contact.created and enquiry.created
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://hooks.example.com/culio");
    const headers = init.headers as Record<string, string>;
    const body = String(init.body);
    expect(headers["X-Culio-Signature"]).toBe(`sha256=${createHmac("sha256", secret).update(`${headers["X-Culio-Timestamp"]}.${body}`).digest("hex")}`);
    expect(JSON.parse(body)).toMatchObject({ type: headers["X-Culio-Event"], data: { contact: { phone: "+233241234567" } } });
    const log = await owner.as.query(api.integrations.queries.deliveries, { businessId, endpointId, paginationOpts: { cursor: null, numItems: 10 } });
    expect(log.page.map(row => [row.status, row.attempts, row.responseStatus])).toEqual([["delivered", 1, 200], ["delivered", 1, 200]]);
    expect(await t.run(ctx => ctx.db.get(endpointId))).toMatchObject({ status: "active", failureCount: 0, lastDeliveryAt: expect.any(Number) });

    // A test event, and a rotated secret signs new deliveries.
    const { secret: rotated } = await owner.as.action(api.integrations.actions.rotateWebhookSecret, { businessId, endpointId });
    await owner.as.mutation(api.integrations.mutations.sendTestEvent, { businessId, endpointId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const [, testInit] = fetchMock.mock.calls[2];
    const testHeaders = testInit.headers as Record<string, string>;
    expect(testHeaders["X-Culio-Signature"]).toBe(`sha256=${createHmac("sha256", rotated).update(`${testHeaders["X-Culio-Timestamp"]}.${String(testInit.body)}`).digest("hex")}`);
  });

  test("failures retry 5 times with backoff, then fail; 20 failures in a row pause the endpoint", async () => {
    const { t, owner, businessId, endpointId } = await withEndpoint();
    await owner.as.mutation(api.integrations.mutations.updateWebhookEndpoint, { businessId, endpointId, events: ["contact.created"] });
    const fetchMock = vi.fn(async () => new Response("nope", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    await createContact(t, owner, businessId);
    await t.finishAllScheduledFunctions(vi.runAllTimers, 50);
    expect(fetchMock).toHaveBeenCalledTimes(6);
    const [delivery] = await t.run(ctx => ctx.db.query("webhookDeliveries").collect());
    expect(delivery).toMatchObject({ status: "failed", attempts: 6, responseStatus: 500 });
    expect(await t.run(ctx => ctx.db.get(endpointId))).toMatchObject({ status: "failing", failureCount: 6 });

    await t.run(ctx => ctx.db.patch(endpointId, { failureCount: 19 }));
    await createContact(t, owner, businessId, "0207654321");
    await t.finishAllScheduledFunctions(vi.runAllTimers, 50);
    expect(await t.run(ctx => ctx.db.get(endpointId))).toMatchObject({ status: "paused", failureCount: 20 });
    expect(fetchMock).toHaveBeenCalledTimes(7);
    expect((await owner.as.query(api.integrations.queries.cards, { businessId })).find(card => card.key === "zapier_webhook")?.status).toBe("needs_action");

    // Paused endpoints get nothing; resuming clears the count.
    await createContact(t, owner, businessId, "0201231234");
    await t.finishAllScheduledFunctions(vi.runAllTimers, 50);
    expect(fetchMock).toHaveBeenCalledTimes(7);
    await owner.as.mutation(api.integrations.mutations.setWebhookStatus, { businessId, endpointId, paused: false });
    expect(await t.run(ctx => ctx.db.get(endpointId))).toMatchObject({ status: "active", failureCount: 0 });

    await owner.as.mutation(api.integrations.mutations.deleteWebhookEndpoint, { businessId, endpointId });
    expect(await t.run(ctx => ctx.db.query("webhookDeliveries").collect())).toHaveLength(0);
  });

  test("no deliveries when the plan lacks api_webhooks; cleanup removes expired rows", async () => {
    const { t, owner, businessId } = await withEndpoint();
    const fetchMock = vi.fn(async () => new Response("ok"));
    vi.stubGlobal("fetch", fetchMock);
    const key = await owner.as.mutation(api.integrations.mutations.connectWebsiteForm, { businessId });
    usePlan("trial");
    // The form itself needs `integrations`, so record the event directly.
    await t.run(async ctx => {
      const { recordEvent } = await import("../convex/core/events");
      await recordEvent(ctx, { businessId, type: "contact.created", summary: "x" });
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(key).toBeTruthy();

    await t.run(ctx => ctx.db.insert("requestGuards", { key: "old", windowStart: 1, count: 1, expiresAt: Date.now() - 1 }));
    await t.mutation(internal.integrations.internal.cleanup, {});
    expect(await t.run(ctx => ctx.db.query("requestGuards").collect())).toHaveLength(0);
  });
});
