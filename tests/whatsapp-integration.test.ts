// A4.1 Meta WhatsApp Cloud API adapter, against hand-written fixtures (tests/fixtures/meta/README.md).
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { upsertContactByPhone } from "../convex/core/contacts";
import { getOrCreateConversation } from "../convex/core/conversations";
import { bytesToBase64, encryptSecret } from "../convex/lib/crypto";
import { enqueueMessage } from "../convex/messaging/lib";
import {
  buildMessagePayload, buildTemplatePayload, mapMetaError, metaCloudAdapter, metaTemplateName, parseMetaEvents, toPositional,
  verifyMetaSignature, verifySubscription,
} from "../convex/messaging/providers/metaCloud";
import inboundText from "./fixtures/meta/inbound-text.json";
import inboundMixed from "./fixtures/meta/inbound-interactive-media-referral.json";
import statuses from "./fixtures/meta/statuses.json";
import templateStatus from "./fixtures/meta/template-status.json";
import sendSuccess from "./fixtures/meta/send-success.json";
import errorWindow from "./fixtures/meta/error-window.json";
import errorRateLimit from "./fixtures/meta/error-rate-limit.json";
import { createUser, createWorkspace, setupConvex, type TestConvex } from "./helpers/workspace";

const gate = vi.hoisted(() => ({ live: true }));
vi.mock("../convex/core/hooks", async importOriginal => {
  const actual = await importOriginal<typeof import("../convex/core/hooks")>();
  return { ...actual, canSendLive: async () => gate.live };
});

const APP_SECRET = "test-app-secret";
const KEY = bytesToBase64(new Uint8Array(32).map((_, index) => index + 1));
const PHONE_NUMBER_ID = "109000000000001";
const sign = (body: string) => `sha256=${createHmac("sha256", APP_SECRET).update(body).digest("hex")}`;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse("2026-11-25T12:00:00Z") });
  vi.stubEnv("META_APP_SECRET", APP_SECRET);
  vi.stubEnv("META_WEBHOOK_VERIFY_TOKEN", "verify-me");
  vi.stubEnv("MESSAGING_ENCRYPTION_KEY", KEY);
  vi.spyOn(Math, "random").mockReturnValue(0.99);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("payloads and mapping", () => {
  test("message payloads for text, templates and media", () => {
    expect(buildMessagePayload({ to: "+233241234567", body: "Hello" })).toEqual({
      messaging_product: "whatsapp", recipient_type: "individual", to: "233241234567", type: "text", text: { body: "Hello", preview_url: false },
    });
    expect(buildMessagePayload({ to: "+233241234567", body: "ignored", template: { name: "spring_promo", language: "en", variables: ["Ama", ""] } })).toMatchObject({
      type: "template", template: { name: "spring_promo", language: { code: "en" }, components: [{ type: "body", parameters: [{ type: "text", text: "Ama" }, { type: "text", text: " " }] }] },
    });
    expect(buildMessagePayload({ to: "+1", body: "Look", media: { url: "https://x.test/a.jpg", mimeType: "image/jpeg" } })).toMatchObject({ type: "image", image: { link: "https://x.test/a.jpg", caption: "Look" } });
    expect(buildMessagePayload({ to: "+1", body: "", media: { url: "https://x.test/a.pdf", mimeType: "application/pdf", fileName: "menu.pdf" } }))
      .toMatchObject({ type: "document", document: { link: "https://x.test/a.pdf", filename: "menu.pdf" } });
  });

  test("templates use positional variables with examples, buttons and categories", () => {
    expect(toPositional("Hi {{first_name}}, from {{ business_name }} ({{first_name}}) {{unknown}}", ["first_name", "business_name"]))
      .toBe("Hi {{1}}, from {{2}} ({{1}}) {{unknown}}");
    expect(metaTemplateName("Spring Promo – 20%!")).toBe("spring_promo_20");
    const payload = buildTemplatePayload({
      name: "Spring Promo", language: "en", body: "Hi {{first_name}}, offers at {{business_name}}.", variables: ["first_name", "business_name"],
      footer: "Reply STOP to opt out.", buttons: [{ type: "quick_reply", text: "Book" }, { type: "url", text: "Site", value: "https://x.test" }], waCategory: "utility",
    } as never);
    expect(payload).toEqual({
      name: "spring_promo", language: "en", category: "UTILITY",
      components: [
        { type: "BODY", text: "Hi {{1}}, offers at {{2}}.", example: { body_text: [["Ama", "Your business"]] } },
        { type: "FOOTER", text: "Reply STOP to opt out." },
        { type: "BUTTONS", buttons: [{ type: "QUICK_REPLY", text: "Book" }, { type: "URL", text: "Site", url: "https://x.test" }] },
      ],
    });
  });

  test("Meta error codes map to failure reasons; only rate limits retry", () => {
    expect(mapMetaError(130429)).toEqual({ reason: "provider_error", retryable: true });
    expect(mapMetaError(undefined, 429)).toEqual({ reason: "provider_error", retryable: true });
    expect(mapMetaError(131047)).toEqual({ reason: "window_closed", retryable: false });
    expect(mapMetaError(131026).reason).toBe("whatsapp_unavailable");
    expect(mapMetaError(131050).reason).toBe("opted_out");
    expect(mapMetaError(131030).reason).toBe("invalid_number");
    expect(mapMetaError(132001).reason).toBe("template_not_approved");
    expect(mapMetaError(190).reason).toBe("channel_disconnected");
    expect(mapMetaError(1, 500)).toEqual({ reason: "provider_error", retryable: false });
  });
});

describe("webhooks", () => {
  test("signature and subscription checks", async () => {
    const body = JSON.stringify(inboundText);
    expect(await verifyMetaSignature(body, sign(body), APP_SECRET)).toBe(true);
    expect(await verifyMetaSignature(body + " ", sign(body), APP_SECRET)).toBe(false);
    expect(await verifyMetaSignature(body, sign(body), undefined)).toBe(false);
    expect(await verifyMetaSignature(body, "sha1=abc", APP_SECRET)).toBe(false);
    const params = (token: string) => new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": token, "hub.challenge": "1158201444" });
    expect(verifySubscription(params("verify-me"))).toBe("1158201444");
    expect(verifySubscription(params("wrong"))).toBeNull();
    const parsed = await metaCloudAdapter.parseWebhook!({ headers: { "x-hub-signature-256": "sha256=00" }, rawBody: body });
    expect(parsed).toEqual({ verified: false, events: [] });
  });

  test("parsing messages, statuses and template updates; unknown types are ignored or labelled", () => {
    expect(parseMetaEvents(inboundText)).toEqual([{
      kind: "inbound", eventId: "wamid.INBOUND1", channelType: "whatsapp", from: "+233241234567", body: "Hi, do you have braids appointments on Saturday?",
      providerMessageId: "wamid.INBOUND1", at: 1795608000000, accountId: PHONE_NUMBER_ID, profileName: "Ama Mensah",
    }]);
    const mixed = parseMetaEvents(inboundMixed);
    expect(mixed.map(event => event.kind === "inbound" && [event.body, event.profileName, event.media?.mimeType, event.referral?.sourceId])).toEqual([
      ["Book now", "Kofi", undefined, undefined],
      ["This style please", "Kofi", "image/jpeg", undefined],
      ["I saw your ad", "Esi", undefined, "120200000000001"],
      ["[location message]", "Esi", undefined, undefined],
    ]);
    expect(parseMetaEvents(statuses)).toEqual([
      { kind: "status", eventId: "wamid.OUTBOUND1:sent", providerMessageId: "wamid.OUTBOUND1", status: "sent", at: 1795608100000 },
      { kind: "status", eventId: "wamid.OUTBOUND1:delivered", providerMessageId: "wamid.OUTBOUND1", status: "delivered", at: 1795608102000 },
      { kind: "status", eventId: "wamid.OUTBOUND1:read", providerMessageId: "wamid.OUTBOUND1", status: "read", at: 1795608110000 },
      { kind: "status", eventId: "wamid.OUTBOUND2:failed", providerMessageId: "wamid.OUTBOUND2", status: "failed", at: 1795608120000, failureReason: "whatsapp_unavailable", detail: "Message undeliverable" },
    ]);
    expect(parseMetaEvents(templateStatus)).toEqual([
      { kind: "template_status", eventId: "900000000000001:APPROVED", providerTemplateId: "900000000000001", status: "approved", reason: undefined },
      { kind: "template_status", eventId: "900000000000002:REJECTED", providerTemplateId: "900000000000002", status: "rejected", reason: "INCORRECT_CATEGORY" },
    ]);
    expect(parseMetaEvents({ object: "page", entry: [] })).toEqual([]);
    expect(parseMetaEvents(null)).toEqual([]);
  });
});

describe("sending", () => {
  const channel = { phoneNumberId: PHONE_NUMBER_ID } as never;
  const input = { channel, secrets: { accessToken: "token-1" }, to: "+233241234567", body: "Hello" };

  test("success, rate limit, window, server error, connection failure and missing credentials", async () => {
    const fetchMock = vi.fn(async () => json(sendSuccess));
    vi.stubGlobal("fetch", fetchMock);
    expect(await metaCloudAdapter.send(input)).toEqual({ ok: true, providerMessageId: "wamid.OUTBOUND1" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://graph.facebook.com/v21.0/${PHONE_NUMBER_ID}/messages`);
    expect(init.headers).toMatchObject({ Authorization: "Bearer token-1" });
    expect(JSON.parse(init.body as string)).toMatchObject({ to: "233241234567", type: "text" });

    fetchMock.mockImplementation(async () => json(errorRateLimit, 429));
    expect(await metaCloudAdapter.send(input)).toMatchObject({ ok: false, retryable: true, reason: "provider_error" });
    fetchMock.mockImplementation(async () => json(errorWindow, 400));
    expect(await metaCloudAdapter.send(input)).toMatchObject({ ok: false, retryable: false, reason: "window_closed", detail: expect.stringContaining("131047") });
    fetchMock.mockImplementation(async () => new Response("upstream error", { status: 502 }));
    expect(await metaCloudAdapter.send(input)).toMatchObject({ ok: false, retryable: false, reason: "provider_error" });
    fetchMock.mockImplementation(async () => { throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } }); });
    expect(await metaCloudAdapter.send(input)).toMatchObject({ ok: false, retryable: true, reason: "provider_error" });
    fetchMock.mockImplementation(async () => { throw new Error("socket hang up after sending"); });
    expect(await metaCloudAdapter.send(input)).toMatchObject({ ok: false, retryable: false });
    expect(await metaCloudAdapter.send({ ...input, secrets: null })).toMatchObject({ ok: false, reason: "channel_disconnected" });
  });

  test("template submission returns the provider id and maps the status", async () => {
    const fetchMock = vi.fn(async () => json({ id: "900000000000001", status: "PENDING", category: "MARKETING" }));
    vi.stubGlobal("fetch", fetchMock);
    const template = { name: "Spring", language: "en", body: "Hi {{first_name}}.", variables: ["first_name"], buttons: [], waCategory: "marketing" } as never;
    expect(await metaCloudAdapter.submitTemplate!({ channel: { wabaId: "209000000000001" } as never, secrets: { accessToken: "t" }, template }))
      .toEqual({ providerTemplateId: "900000000000001", status: "submitted" });
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe("https://graph.facebook.com/v21.0/209000000000001/message_templates");
    fetchMock.mockImplementation(async () => json({ error: { message: "Invalid parameter", code: 100 } }, 400));
    await expect(metaCloudAdapter.submitTemplate!({ channel: { wabaId: "1" } as never, secrets: { accessToken: "t" }, template })).rejects.toThrow("Invalid parameter");
  });
});

async function liveWorkspace(t: TestConvex) {
  const owner = await createUser(t, "owner@example.com");
  const ws = await createWorkspace(t, owner);
  const channelId = await t.run(async ctx => {
    await ctx.db.patch(ws.whatsappChannelId, { isDefault: false });
    const id = await ctx.db.insert("channels", {
      businessId: ws.businessId, type: "whatsapp", provider: "meta_cloud", status: "connected", setupStep: 7, displayName: "Glow Salon",
      phoneNumber: "+233200000000", phoneNumberId: PHONE_NUMBER_ID, wabaId: "209000000000001",
      capabilities: { twoWay: true, media: true, templates: true }, isDefault: true, createdAt: 0, updatedAt: 0,
    });
    const secret = await encryptSecret(JSON.stringify({ accessToken: "live-token" }), KEY);
    await ctx.db.insert("channelSecrets", { channelId: id, businessId: ws.businessId, ...secret, updatedAt: 0 });
    return id;
  });
  return { owner, ...ws, channelId };
}

const webhook = (t: TestConvex, payload: unknown, signature?: string) => {
  const rawBody = JSON.stringify(payload);
  return t.action(internal.messaging.webhooks.processMetaWebhook, { headers: { "x-hub-signature-256": signature ?? sign(rawBody) }, rawBody });
};

describe("end to end on a meta_cloud channel", () => {
  test("send with decrypted credentials, then receipts move the message forward", async () => {
    const t = setupConvex();
    const { businessId, channelId } = await liveWorkspace(t);
    const fetchMock = vi.fn(async () => json(sendSuccess));
    vi.stubGlobal("fetch", fetchMock);
    const contactId = await t.run(async ctx => {
      const { contactId } = await upsertContactByPhone(ctx, { businessId, phone: "0241234567", source: "manual", actor: { type: "system" }, defaults: { consent: { status: "granted" } } });
      const conversationId = await getOrCreateConversation(ctx, { businessId, contactId, channelType: "whatsapp" });
      await ctx.db.patch(conversationId, { waWindowExpiresAt: Date.now() + 60_000 });
      return contactId;
    });
    const result = await t.run(ctx => enqueueMessage(ctx, { businessId, contactId, channel: "whatsapp", body: "Your table is ready", purpose: "service", source: { type: "api" } }));
    expect(result).toMatchObject({ ok: true });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers).toMatchObject({ Authorization: "Bearer live-token" });
    const messageId = (result as { messageId: Id<"messages"> }).messageId;
    expect(await t.run(ctx => ctx.db.get(messageId))).toMatchObject({ status: "sent", providerMessageId: "wamid.OUTBOUND1", channelId, costMinor: 0 });

    expect(await webhook(t, statuses)).toEqual({ status: 200 });
    expect(await t.run(ctx => ctx.db.get(messageId))).toMatchObject({ status: "read" });
    expect(await webhook(t, statuses, "sha256=bad")).toEqual({ status: 401 });
  });

  test("inbound messages create contacts with the profile name, ad referrals are sourced, duplicates are ignored", async () => {
    const t = setupConvex();
    const { businessId } = await liveWorkspace(t);
    expect(await webhook(t, inboundText)).toEqual({ status: 200 });
    expect(await webhook(t, inboundText)).toEqual({ status: 200 });
    expect(await webhook(t, inboundMixed)).toEqual({ status: 200 });
    const contacts = await t.run(ctx => ctx.db.query("contacts").withIndex("by_business_created", q => q.eq("businessId", businessId)).collect());
    expect(contacts.map(c => [c.phone, c.firstName, c.source, c.sourceDetail ?? null])).toEqual([
      ["+233241234567", "Ama Mensah", "inbound", null],
      ["+233201234567", "Kofi", "inbound", null],
      ["+233551234567", "Esi", "ads", "120200000000001"],
    ]);
    const inbound = (await t.run(ctx => ctx.db.query("messages").collect())).filter(message => message.direction === "inbound");
    expect(inbound.map(message => message.body)).toEqual([
      "Hi, do you have braids appointments on Saturday?", "Book now", "This style please", "I saw your ad", "[location message]",
    ]);
    const unknownChannel = JSON.parse(JSON.stringify(inboundText).replace(PHONE_NUMBER_ID, "999").replace("wamid.INBOUND1", "wamid.OTHER"));
    expect(await t.mutation(internal.messaging.webhooks.applyProviderEvents, { provider: "meta_cloud", events: parseMetaEvents(unknownChannel) }))
      .toEqual({ inbound: 0, statuses: 0, templates: 0, ignored: 1 });
  });

  test("template status updates approve or reject submitted templates and notify the team", async () => {
    const t = setupConvex();
    const { businessId, owner } = await liveWorkspace(t);
    const [approved, rejected] = await t.run(ctx => Promise.all(["900000000000001", "900000000000002"].map(providerTemplateId => ctx.db.insert("templates", {
      businessId, name: `T${providerTemplateId.slice(-1)}`, category: "promo", channel: "whatsapp", language: "en", body: "Hi {{first_name}}.",
      variables: ["first_name"], buttons: [], status: "submitted", providerTemplateId, createdBy: owner.id, createdAt: 0, updatedAt: 0,
    }))));
    await webhook(t, templateStatus);
    expect((await t.run(ctx => ctx.db.get(approved)))?.status).toBe("approved");
    expect(await t.run(ctx => ctx.db.get(rejected))).toMatchObject({ status: "rejected", rejectionReason: "INCORRECT_CATEGORY" });
    expect((await t.run(ctx => ctx.db.query("notifications").collect())).map(row => row.type).sort()).toEqual(["template_approved", "template_rejected"]);
  });
});
