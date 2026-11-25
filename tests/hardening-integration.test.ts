// A4.4 hardening: capture-scan cap, WhatsApp replay guard and retention, sharded period usage.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { upsertContactByPhone } from "../convex/core/contacts";
import { getOrCreateConversation } from "../convex/core/conversations";
import { addPeriodUsage, getUsage, readUsage } from "../convex/core/usage";
import { enqueueMessage } from "../convex/messaging/lib";
import { SCANS_RECORDED_PER_MINUTE } from "../convex/capture/lib";
import { MAX_EVENT_AGE_MS } from "../convex/messaging/webhooks";
import { createUser, createWorkspace, expectAppError, setupConvex } from "./helpers/workspace";

const DAY = 86_400_000;

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse("2026-11-25T12:00:00Z") });
  vi.stubEnv("SITE_URL", "https://culio.test");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function setup() {
  const t = setupConvex();
  const owner = await createUser(t, "owner@example.com");
  return { t, owner, ...(await createWorkspace(t, owner)) };
}

test("capture links always redirect, but count at most 60 opens a minute", async () => {
  const { t, owner, businessId, whatsappChannelId } = await setup();
  const { code, linkId } = await owner.as.mutation(api.capture.mutations.create, { businessId, channelId: whatsappChannelId, kind: "qr", name: "Counter", openingMessage: "Hi" });
  for (let index = 0; index < SCANS_RECORDED_PER_MINUTE + 5; index++) {
    expect(await t.mutation(internal.capture.internal.scan, { code })).toMatchObject({ prefilledText: expect.stringContaining("Hi") });
  }
  const stats = async () => (await owner.as.query(api.capture.queries.get, { businessId, linkId })).stats.scans;
  expect(await stats()).toBe(SCANS_RECORDED_PER_MINUTE);
  expect(await t.run(ctx => ctx.db.query("events").collect())).toHaveLength(SCANS_RECORDED_PER_MINUTE);
  vi.advanceTimersByTime(60_000);
  await t.mutation(internal.capture.internal.scan, { code });
  expect(await stats()).toBe(SCANS_RECORDED_PER_MINUTE + 1);
});

test("stale WhatsApp inbound events are ignored as replays; old webhook ids are cleaned up", async () => {
  const { t, businessId } = await setup();
  await t.run(ctx => ctx.db.insert("channels", {
    businessId, type: "whatsapp", provider: "meta_cloud", status: "connected", setupStep: 7, displayName: "Shop", phoneNumber: "+233200000000",
    phoneNumberId: "109000000000001", capabilities: { twoWay: true, media: true, templates: true }, isDefault: false, createdAt: 0, updatedAt: 0,
  }));
  const inbound = (eventId: string, at: number) => ({ kind: "inbound" as const, eventId, channelType: "whatsapp" as const, from: "+233241234567", body: "Hello", providerMessageId: eventId, at, accountId: "109000000000001" });
  const stale = await t.mutation(internal.messaging.webhooks.applyProviderEvents, { provider: "meta_cloud", events: [inbound("wamid.old", Date.now() - MAX_EVENT_AGE_MS - 1)] });
  expect(stale).toMatchObject({ inbound: 0, ignored: 1 });
  expect(await t.run(ctx => ctx.db.query("messages").collect())).toHaveLength(0);
  const fresh = await t.mutation(internal.messaging.webhooks.applyProviderEvents, { provider: "meta_cloud", events: [inbound("wamid.new", Date.now())] });
  expect(fresh).toMatchObject({ inbound: 1 });
  // Replaying the same fresh event is a no-op (dedupe by event id).
  expect(await t.mutation(internal.messaging.webhooks.applyProviderEvents, { provider: "meta_cloud", events: [inbound("wamid.new", Date.now())] })).toMatchObject({ inbound: 0, ignored: 1 });

  await t.run(ctx => ctx.db.insert("webhookEvents", { provider: "meta_cloud", eventId: "ancient", receivedAt: Date.now() - 31 * DAY }));
  await t.mutation(internal.integrations.internal.cleanup, {});
  expect((await t.run(ctx => ctx.db.query("webhookEvents").collect())).map(row => row.eventId)).toEqual(["wamid.new"]);
});

test("live usage goes to sharded rollups and never writes the businessUsage row", async () => {
  const { t, businessId } = await setup();
  await t.run(async ctx => {
    const row = await getUsage(ctx, businessId);
    await ctx.db.patch(row._id, { periodSmsSegments: 3, periodWhatsappMessages: 2 }); // recorded before A4.4 this month
  });
  const before = await t.run(ctx => getUsage(ctx, businessId));
  for (let index = 0; index < 5; index++) await t.run(ctx => addPeriodUsage(ctx, businessId, { whatsappMessages: 1 }));
  await t.run(ctx => addPeriodUsage(ctx, businessId, { smsSegments: 4 }));
  expect(await t.run(ctx => getUsage(ctx, businessId))).toEqual(before);
  expect(await t.run(ctx => readUsage(ctx, businessId))).toMatchObject({ periodWhatsappMessages: 7, periodSmsSegments: 7 });
  expect(await t.run(ctx => readUsage(ctx, businessId, { period: false }))).toMatchObject({ periodWhatsappMessages: 2, periodSmsSegments: 3 });

  // A new month starts from zero.
  vi.setSystemTime(Date.parse("2026-12-02T12:00:00Z"));
  expect(await t.run(ctx => readUsage(ctx, businessId))).toMatchObject({ period: "2026-12", periodWhatsappMessages: 0, periodSmsSegments: 0 });
});

test("media sends are checked against the stored file's real type and size", async () => {
  const { t, businessId } = await setup();
  const contactId = await t.run(async ctx => {
    const { contactId } = await upsertContactByPhone(ctx, { businessId, phone: "0241234567", source: "manual", actor: { type: "system" }, defaults: { consent: { status: "granted", source: "test" } } });
    const conversationId = await getOrCreateConversation(ctx, { businessId, contactId, channelType: "whatsapp" });
    await ctx.db.patch(conversationId, { waWindowExpiresAt: Date.now() + DAY });
    return contactId;
  });
  const store = (bytes: number, type: string) => t.run(ctx => ctx.storage.store(new Blob([new Uint8Array(bytes)], { type })));
  const send = (storageId: Awaited<ReturnType<typeof store>>, mimeType: string) => t.run(ctx => enqueueMessage(ctx, {
    businessId, contactId, channel: "whatsapp", body: "", media: { storageId, mimeType }, purpose: "service", source: { type: "system" },
  }));

  expect(await send(await store(1024, "image/png"), "image/png")).toMatchObject({ ok: true });
  // The caller's claimed type doesn't matter: the stored file's type is checked.
  await expectAppError(send(await store(1024, "application/x-msdownload"), "image/png"), "VALIDATION");
  await expectAppError(send(await store(6 * 1024 * 1024, "image/jpeg"), "image/jpeg"), "VALIDATION");
  const gone = await store(10, "image/png");
  await t.run(ctx => ctx.storage.delete(gone));
  await expectAppError(send(gone, "image/png"), "NOT_FOUND");
});
