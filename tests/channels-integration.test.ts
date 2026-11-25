import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { addMember, createUser, createWorkspace, expectAppError, setupConvex } from "./helpers/workspace";

beforeEach(() => vi.useFakeTimers({ now: Date.parse("2026-11-25T12:00:00Z") }));
afterEach(() => vi.useRealTimers());

async function setup() {
  const t = setupConvex();
  const owner = await createUser(t, "owner@example.com");
  const ws = await createWorkspace(t, owner);
  return { t, owner, ...ws };
}

test("list and overview never expose credentials; members can read, only channels.manage can change", async () => {
  const { t, owner, businessId, whatsappChannelId } = await setup();
  await t.run(ctx => ctx.db.insert("channelSecrets", { channelId: whatsappChannelId, businessId, ciphertext: "secret-cipher", iv: "iv", updatedAt: 0 }));
  const agent = await createUser(t, "agent@example.com");
  const stranger = await createUser(t, "stranger@example.com");
  await addMember(t, businessId, agent, "agent");
  const channels = await agent.as.query(api.channels.queries.list, { businessId });
  expect(channels.map(channel => [channel.type, channel.demo, channel.status, channel.isDefault])).toEqual([["sms", true, "connected", true], ["whatsapp", true, "connected", true]]);
  expect(JSON.stringify(channels)).not.toContain("secret-cipher");
  expect(await owner.as.query(api.channels.queries.overview, { businessId })).toMatchObject({ smsCredits: 0, whatsappSignupAvailable: false, links: { qr: 0 } });
  await expectAppError(stranger.as.query(api.channels.queries.list, { businessId }), "NOT_FOUND");
  await expectAppError(agent.as.mutation(api.channels.mutations.disconnect, { businessId, channelId: whatsappChannelId }), "FORBIDDEN");
  await expectAppError(agent.as.mutation(api.channels.mutations.connectDemo, { businessId }), "FORBIDDEN");
});

test("disconnect notifies the team and blocks sends; connectDemo reconnects; setDefault switches the default", async () => {
  const { t, owner, businessId, smsChannelId } = await setup();
  await owner.as.mutation(api.channels.mutations.disconnect, { businessId, channelId: smsChannelId });
  expect((await t.run(ctx => ctx.db.get(smsChannelId)))?.status).toBe("disconnected");
  expect(await t.run(ctx => ctx.db.query("notifications").collect())).toMatchObject([{ type: "channel_disconnected", severity: "critical", href: "/dashboard/channels/sms" }]);
  expect(await t.run(ctx => ctx.db.query("auditLog").collect())).toMatchObject([{ action: "channel.disconnected" }]);
  await expectAppError(owner.as.mutation(api.channels.mutations.sendTest, { businessId, channelType: "sms", phone: "0241234567" }), "SEND_BLOCKED");
  const ids = await owner.as.mutation(api.channels.mutations.connectDemo, { businessId });
  expect(ids.sms).toBe(smsChannelId);
  expect((await t.run(ctx => ctx.db.get(smsChannelId)))?.status).toBe("connected");
  const second = await t.run(ctx => ctx.db.insert("channels", {
    businessId, type: "sms", provider: "sms:test", status: "connected", setupStep: 5, displayName: "SHOP",
    capabilities: { twoWay: false, media: false, templates: false }, isDefault: false, createdAt: 0, updatedAt: 0,
  }));
  await owner.as.mutation(api.channels.mutations.setDefault, { businessId, channelId: second });
  expect((await t.run(ctx => ctx.db.query("channels").collect())).filter(c => c.type === "sms").map(c => [c.displayName, c.isDefault])).toEqual([["CULIO", false], ["SHOP", true]]);
});

test("sendTest: SMS goes out on the demo channel; WhatsApp needs an approved template", async () => {
  const { t, owner, businessId } = await setup();
  const sms = await owner.as.mutation(api.channels.mutations.sendTest, { businessId, channelType: "sms", phone: "0241234567" });
  expect(sms.demo).toBe(true);
  expect((await t.run(ctx => ctx.db.get(sms.messageId)))?.body).toBe("This is a test message from owner's business on Culio.");
  const blocked = await expectAppError(owner.as.mutation(api.channels.mutations.sendTest, { businessId, channelType: "whatsapp", phone: "0241234567" }), "SEND_BLOCKED");
  expect(blocked.message).toMatch(/approved template/);
  await t.run(ctx => ctx.db.insert("templates", {
    businessId, name: "Hello", category: "announcement", channel: "whatsapp", language: "en", body: "Hello from {{business_name}}.", variables: ["business_name"],
    buttons: [], status: "approved", waCategory: "utility", createdBy: "system", createdAt: 0, updatedAt: 0,
  }));
  const wa = await owner.as.mutation(api.channels.mutations.sendTest, { businessId, channelType: "whatsapp", phone: "0241234567" });
  expect(await t.run(ctx => ctx.db.get(wa.messageId))).toMatchObject({ kind: "template", body: "Hello from owner's business." });
});

test("segment rule options list tags, active members, branches, custom fields and sent campaigns", async () => {
  const { t, owner, businessId } = await setup();
  await t.run(async ctx => {
    await ctx.db.insert("tags", { businessId, name: "VIP", color: "orange", contactCount: 0, createdAt: 0 });
    await ctx.db.insert("customFields", { businessId, key: "vip_level", label: "VIP level", type: "number", createdAt: 0 });
    await ctx.db.insert("customFields", { businessId, key: "old", label: "Old", type: "text", archivedAt: 1, createdAt: 0 });
  });
  const options = await owner.as.query(api.segments.queries.ruleOptions, { businessId });
  expect(options.tags.map(tag => tag.name)).toEqual(["VIP"]);
  expect(options.members).toEqual([{ userId: owner.id, name: "owner" }]);
  expect(options.branches.map(branch => branch.name)).toEqual(["Main branch"]);
  expect(options.customFields).toEqual([{ key: "vip_level", label: "VIP level", type: "number", options: undefined }]);
  expect(options.campaigns).toEqual([]);
});
