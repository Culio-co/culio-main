import { afterEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { linearGraph, type BlockType } from "../convex/automations/graph";
import { stripAssignment } from "../convex/migrations/removeChatAssignment";
import { createUser, createWorkspace, setupConvex } from "./helpers/workspace";

afterEach(() => { vi.useRealTimers(); });

const legacyGraph = () => linearGraph([
  { id: "trigger", type: "trigger", config: { type: "capture_link" } },
  { id: "assign", type: "assign_conversation" as BlockType, config: { userId: "auto" } }, // removed block type
  { id: "task", type: "create_task", config: { title: "Follow up", dueInMinutes: 0, assignee: "conversation_assignee" } },
  { id: "end", type: "stop" },
]);

test("stripAssignment drops assign blocks, re-links their edges and retargets task assignees", () => {
  const graph = stripAssignment(legacyGraph())!;
  expect(graph.nodes.map(node => node.id)).toEqual(["trigger", "task", "end"]);
  expect(graph.edges.map(edge => [edge.source, edge.target])).toEqual([["trigger", "task"], ["task", "end"]]);
  expect(graph.nodes.find(node => node.id === "task")?.config.assignee).toBe("owner");
  expect(stripAssignment(graph)).toBeNull();
});

test("the migration clears every stored trace of chat assignment", async () => {
  vi.useFakeTimers();
  const t = setupConvex();
  const owner = await createUser(t, "migration-owner@example.invalid");
  const { businessId, whatsappChannelId } = await createWorkspace(t, owner);
  const contactId = await owner.as.mutation(api.contacts.mutations.create, { businessId, phone: "+233241234567", fields: {} });
  const ids = await t.run(async ctx => {
    const now = Date.now();
    const settings = (await ctx.db.query("businessSettings").withIndex("by_business", q => q.eq("businessId", businessId)).unique())!;
    await ctx.db.patch(settings._id, { messaging: { ...settings.messaging, autoAssign: { mode: "round_robin", memberUserIds: [owner.id], cursor: 1 } } });
    const conversationId = await ctx.db.insert("conversations", {
      businessId, contactId, status: "open", assigneeUserId: owner.id, lastMessageAt: now, lastMessagePreview: "", lastMessageDirection: "inbound",
      lastChannel: "whatsapp", unreadCount: 0, needsReply: false, createdAt: now,
    });
    const linkId = await ctx.db.insert("captureLinks", {
      businessId, kind: "qr", name: "Counter", code: "abc", refToken: "REF-ABCDE", channelId: whatsappChannelId, destination: "whatsapp",
      openingMessage: "Hi", tagIds: [], assigneeUserId: owner.id, createdBy: owner.id, createdAt: now,
    });
    const conversionId = await ctx.db.insert("conversions", {
      businessId, contactId, conversationId, type: "booking", reactivation: false, markedBy: owner.id, assigneeUserId: owner.id, at: now,
    });
    const automationId = await ctx.db.insert("automations", {
      businessId, name: "Lead capture", category: "lead_capture", status: "active", triggerType: "capture_link", triggerConfig: { type: "capture_link" },
      graph: legacyGraph(), publishedGraph: legacyGraph(), version: 1, publishedVersion: 1,
      settings: { reentry: "never", respectQuietHours: true }, createdBy: owner.id, createdAt: now, updatedAt: now,
    });
    return { settingsId: settings._id, conversationId, linkId, conversionId, automationId };
  });

  await t.mutation(internal.migrations.removeChatAssignment.run, {});
  await t.finishAllScheduledFunctions(vi.runAllTimers);

  const after = await t.run(async ctx => ({
    settings: await ctx.db.get(ids.settingsId), conversation: await ctx.db.get(ids.conversationId),
    link: await ctx.db.get(ids.linkId), conversion: await ctx.db.get(ids.conversionId), automation: await ctx.db.get(ids.automationId),
  }));
  expect(after.settings?.messaging).not.toHaveProperty("autoAssign");
  expect(after.settings?.messaging.followUpSlaMinutes).toBe(60);
  expect(after.conversation).not.toHaveProperty("assigneeUserId");
  expect(after.link).not.toHaveProperty("assigneeUserId");
  expect(after.conversion).not.toHaveProperty("assigneeUserId");
  for (const graph of [after.automation!.graph, after.automation!.publishedGraph!])
    expect(graph.nodes.some(node => node.type === "assign_conversation")).toBe(false);
});
