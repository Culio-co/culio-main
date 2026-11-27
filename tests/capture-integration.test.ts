import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { linkUrl, prefilledText, redirectTarget } from "../convex/capture/lib";
import { readStats } from "../convex/core/events";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex } from "./helpers/workspace";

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
  const ws = await createWorkspace(t, owner);
  return { t, owner, ...ws };
}

const fields = { kind: "qr" as const, name: "Store counter", openingMessage: "Hi! I'd like to book a cut" };

test("links on the demo channel: unique code and ref marker, attribution, scans and stats", async () => {
  const { t, owner, businessId, whatsappChannelId } = await setup();
  const tagId = await t.run(ctx => ctx.db.insert("tags", { businessId, name: "QR", color: "orange", contactCount: 0, createdAt: 0 }));
  const created = await owner.as.mutation(api.capture.mutations.create, { businessId, channelId: whatsappChannelId, ...fields, tagIds: [tagId] });
  expect(created.code).toMatch(/^[a-z2-9]{8}$/);
  expect(created.refToken).toMatch(/^REF-[A-Z2-9]{5}$/);
  const second = await owner.as.mutation(api.capture.mutations.create, { businessId, channelId: whatsappChannelId, ...fields });
  expect(second.code).not.toBe(created.code);
  expect(second.refToken).not.toBe(created.refToken);

  const link = await owner.as.query(api.capture.queries.get, { businessId, linkId: created.linkId });
  expect(link).toMatchObject({
    url: `https://culio.test/l/${created.code}`, prefilledText: `Hi! I'd like to book a cut (ref ${created.refToken})`,
    redirectTarget: null, demo: true, channelName: "Culio Demo", stats: { scans: 0, messages: 0, leads: 0, conversions: 0 },
  });

  const scan = await t.mutation(internal.capture.internal.scan, { code: created.code });
  expect(scan).toEqual({ target: null, demo: true, prefilledText: link.prefilledText });
  expect(await t.mutation(internal.capture.internal.scan, { code: "nope1234" })).toBeNull();
  expect(await t.mutation(internal.capture.internal.scan, { code: "../../x" })).toBeNull();

  await owner.as.mutation(api.channels.mutations.simulateInbound, { businessId, phone: "0241234567", body: fields.openingMessage, channelType: "whatsapp", refToken: created.refToken });
  const stats = (await owner.as.query(api.capture.queries.get, { businessId, linkId: created.linkId })).stats;
  expect(stats).toEqual({ scans: 1, messages: 1, leads: 1, conversions: 0 });
  const contact = await t.run(ctx => ctx.db.query("contacts").first());
  expect(contact).toMatchObject({ source: "qr", sourceDetail: created.linkId, tagIds: [tagId] });
  const [scans] = await t.run(ctx => readStats(ctx, { businessId, metric: "capture_scans", dim: `link:${created.linkId}`, fromDay: "2026-11-25", toDay: "2026-11-25" }));
  expect(scans.count).toBe(1);

  await owner.as.mutation(api.capture.mutations.archive, { businessId, linkId: created.linkId });
  expect(await t.mutation(internal.capture.internal.scan, { code: created.code })).toBeNull();
  const listed = await owner.as.query(api.capture.queries.list, { businessId, paginationOpts: { cursor: null, numItems: 10 } });
  expect(listed.page.map(row => row._id)).toEqual([second.linkId]);
  await expectAppError(owner.as.mutation(api.capture.mutations.update, { businessId, linkId: created.linkId, name: "x", openingMessage: "y" }), "CONFLICT");
  await owner.as.mutation(api.capture.mutations.update, { businessId, linkId: second.linkId, name: "Counter (new)", openingMessage: "Hello!", assigneeUserId: owner.id });
  expect(await t.run(ctx => ctx.db.get(second.linkId))).toMatchObject({ name: "Counter (new)", openingMessage: "Hello!", assigneeUserId: owner.id, code: second.code, refToken: second.refToken });
});

test("redirect targets for real numbers; links for live channels need a paid plan", async () => {
  const { t, owner, businessId, smsChannelId } = await setup();
  const link = { openingMessage: "Hi there & hello", refToken: "REF-ABCDE", destination: "whatsapp" as const };
  expect(redirectTarget(link, { provider: "meta_cloud", phoneNumber: "+233 20 000 0000" })).toBe("https://wa.me/233200000000?text=Hi%20there%20%26%20hello%20(ref%20REF-ABCDE)");
  expect(redirectTarget({ ...link, destination: "sms" }, { provider: "sms:x", phoneNumber: "+233200000000" })).toBe("sms:+233200000000?&body=Hi%20there%20%26%20hello%20(ref%20REF-ABCDE)");
  expect(redirectTarget(link, { provider: "meta_cloud", phoneNumber: undefined })).toBeNull();
  expect(prefilledText(link)).toBe("Hi there & hello (ref REF-ABCDE)");
  expect(linkUrl("abc", "")).toBeNull();
  expect(linkUrl("abc", "not a url")).toBeNull();

  await t.run(ctx => ctx.db.patch(smsChannelId, { provider: "sms:test", phoneNumber: "+233200000000" }));
  const data = await expectAppError(owner.as.mutation(api.capture.mutations.create, { businessId, channelId: smsChannelId, ...fields }), "PLAN_LIMIT");
  // A trial has qr_capture for demo channels but not live_channels.
  expect(data.feature).toBe("live_channels");
});

test("permissions and validation", async () => {
  const { t, owner, businessId, whatsappChannelId } = await setup();
  const stranger = await createUser(t, "stranger@example.com");
  const marketer = await createUser(t, "marketer@example.com");
  await addMember(t, businessId, marketer, "marketer");
  await expectAppError(stranger.as.mutation(api.capture.mutations.create, { businessId, channelId: whatsappChannelId, ...fields }), "NOT_FOUND");
  await expectAppError(marketer.as.mutation(api.capture.mutations.create, { businessId, channelId: whatsappChannelId, ...fields }), "FORBIDDEN");
  await expect(marketer.as.query(api.capture.queries.list, { businessId, paginationOpts: { cursor: null, numItems: 5 } })).resolves.toMatchObject({ page: [] });
  await expectAppError(stranger.as.query(api.capture.queries.presets, { businessId }), "NOT_FOUND");
  await expectAppError(owner.as.mutation(api.capture.mutations.create, { businessId, channelId: whatsappChannelId, ...fields, openingMessage: "x".repeat(301) }), "VALIDATION");
  await expectAppError(owner.as.mutation(api.capture.mutations.create, { businessId, channelId: whatsappChannelId, ...fields, assigneeUserId: stranger.id }), "VALIDATION");
  const otherOwner = await createUser(t, "other@example.com");
  const other = await createWorkspace(t, otherOwner);
  await expectAppError(owner.as.mutation(api.capture.mutations.create, { businessId, channelId: other.whatsappChannelId, ...fields }), "NOT_FOUND");
  await t.run(ctx => ctx.db.patch(whatsappChannelId, { status: "disconnected" }));
  await expectAppError(owner.as.mutation(api.capture.mutations.create, { businessId, channelId: whatsappChannelId, ...fields }), "CHANNEL_NOT_READY");
});
