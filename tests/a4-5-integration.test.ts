// A4.5 follow-ups after Agent B's cross-review: live-only segment preview, the Lead capture timeout,
// and branch senders (REQ-B-8).
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Id } from "../convex/_generated/dataModel";
import { api } from "../convex/_generated/api";
import { upsertContactByPhone } from "../convex/core/contacts";
import { getOrCreateConversation } from "../convex/core/conversations";
import { enqueueMessage } from "../convex/messaging/lib";
import { SYSTEM_AUTOMATIONS } from "../convex/automations/system";
import { PREVIEW_SCAN } from "../convex/segments/queries";
import { createUser, createWorkspace, setupConvex } from "./helpers/workspace";

const DAY = 86_400_000;

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse("2026-11-26T12:00:00Z") });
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

test("segment preview ignores newer soft-deleted contacts instead of spending its scan on them", async () => {
  const { t, owner, businessId } = await setup();
  await t.run(async ctx => {
    const { contactId } = await upsertContactByPhone(ctx, { businessId, phone: "0241234567", source: "manual", actor: { type: "system" }, defaults: { consent: { status: "granted", source: "test" } } });
    const { _id, _creationTime, ...older } = (await ctx.db.get(contactId))!;
    void _id; void _creationTime;
    for (let index = 0; index < PREVIEW_SCAN; index++) {
      await ctx.db.insert("contacts", { ...older, phone: `+23324${String(1_000_000 + index)}`, createdAt: older.createdAt + 1 + index, deletedAt: Date.now() });
    }
  });
  const rules = { match: "all" as const, include: [{ field: "consent", op: "is", value: "granted" }], exclude: [] };
  const preview = await owner.as.query(api.segments.queries.preview, { businessId, rules });
  expect(preview).toMatchObject({ scanned: 1, matched: 1, estimatedCount: 1, exact: true });
});

test("built-in WhatsApp questions time out inside the 24-hour window, so the timeout message can still send", () => {
  for (const automation of SYSTEM_AUTOMATIONS) {
    for (const node of automation.graph.nodes) {
      if (node.type !== "ask_question" || node.config?.channel !== "whatsapp") continue;
      expect(Number(node.config.timeoutMinutes), `${automation.systemKey}/${node.id}`).toBeLessThan(24 * 60);
    }
  }
});

test("a Lead capture copy made before the fix warns that its 24-hour WhatsApp wait misses the reply window", async () => {
  const { t, owner, businessId } = await setup();
  const automationId = await owner.as.mutation(api.automations.mutations.createFromTemplate, { businessId, systemKey: "lead_capture" });
  const warning = expect.stringContaining("reply window closes after 24 hours");
  const warnings = async () => (await owner.as.query(api.automations.queries.get, { businessId, automationId })).validation.warnings.map(item => item.message);
  expect(await warnings()).not.toContainEqual(warning);
  await t.run(async ctx => {
    const automation = (await ctx.db.get(automationId))!;
    const nodes = automation.graph.nodes.map(node => node.id === "ask" ? { ...node, config: { ...node.config, timeoutMinutes: 1440 } } : node);
    await ctx.db.patch(automationId, { graph: { ...automation.graph, nodes } });
  });
  expect(await warnings()).toContainEqual(warning);
});

test("sends use the contact's branch sender, falling back to the workspace default", async () => {
  const { t, businessId, branchId, whatsappChannelId } = await setup();
  const { contactId, branchChannelId, otherBranchId } = await t.run(async ctx => {
    const now = Date.now();
    const branchChannelId = await ctx.db.insert("channels", {
      businessId, type: "whatsapp", provider: "demo", status: "connected", setupStep: 0, displayName: "Kumasi WhatsApp",
      capabilities: { twoWay: true, media: true, templates: true }, isDefault: false, createdAt: now, updatedAt: now,
    });
    const otherBranchId = await ctx.db.insert("branches", { businessId, name: "Kumasi", isDefault: false, defaultWhatsappChannelId: branchChannelId, createdAt: now });
    const { contactId } = await upsertContactByPhone(ctx, { businessId, phone: "0241234567", source: "manual", actor: { type: "system" }, defaults: { consent: { status: "granted", source: "test" } } });
    const conversationId = await getOrCreateConversation(ctx, { businessId, contactId, channelType: "whatsapp" });
    await ctx.db.patch(conversationId, { waWindowExpiresAt: now + DAY });
    return { contactId, branchChannelId, otherBranchId };
  });
  const sendFrom = async (branch: Id<"branches"> | undefined) => t.run(async ctx => {
    await ctx.db.patch(contactId, { branchId: branch });
    const result = await enqueueMessage(ctx, { businessId, contactId, channel: "whatsapp", body: "Hello", purpose: "service", source: { type: "system" } });
    if (!result.ok) throw new Error(result.reason);
    return (await ctx.db.get(result.messageId))!.channelId;
  });

  expect(await sendFrom(otherBranchId)).toBe(branchChannelId);
  // A branch without its own sender, or no branch, uses the workspace default.
  expect(await sendFrom(branchId)).toBe(whatsappChannelId);
  expect(await sendFrom(undefined)).toBe(whatsappChannelId);
  // A disconnected branch sender or an archived branch falls back too.
  await t.run(ctx => ctx.db.patch(branchChannelId, { status: "disconnected" }));
  expect(await sendFrom(otherBranchId)).toBe(whatsappChannelId);
  await t.run(async ctx => {
    await ctx.db.patch(branchChannelId, { status: "connected" });
    await ctx.db.patch(otherBranchId, { archivedAt: Date.now() });
  });
  expect(await sendFrom(otherBranchId)).toBe(whatsappChannelId);
});
