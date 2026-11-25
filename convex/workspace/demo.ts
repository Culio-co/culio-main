import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { seedDemo as seedCampaigns } from "../campaigns/lib";
import { ensureDemoChannels } from "../channels/lib";
import { findContactByPhone, setTags, softDeleteContact, upsertContactByPhone } from "../core/contacts";
import { appendMessage, getOrCreateConversation } from "../core/conversations";
import { ALL_DIM } from "../core/events";
import { CAMPAIGN_ACTIVITY, statsDimension } from "../lib/statsScope";
import { audit, requireMember, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { addDays, DAY, dayKey, MINUTE } from "../lib/time";
import { seedDemo as seedTemplates } from "../templates/lib";
import { sampleContact, sampleContactCount, samplePhones, sampleThreads } from "./demoFixtures";

type Seed = Omit<Doc<"demoSeeds">, "_id" | "_creationTime">;
const args = { businessId: v.id("businesses") };
const changed = v.object({ changed: v.boolean() });

function getSeed(ctx: QueryCtx | MutationCtx, businessId: Id<"businesses">) {
  return ctx.db.query("demoSeeds").withIndex("by_business", q => q.eq("businessId", businessId)).unique();
}

export const overview = query({
  args,
  returns: v.union(v.null(), v.object({
    contacts: v.number(),
    conversations: v.number(),
    campaigns: v.number(),
    activity: v.array(v.object({ summary: v.string(), at: v.number() })),
  })),
  handler: async (ctx, { businessId }) => {
    await requireMember(ctx, businessId);
    const seed = await getSeed(ctx, businessId);
    if (!seed) return null;
    const activity = await Promise.all(seed.eventIds.map(id => ctx.db.get(id)));
    return {
      contacts: seed.contactIds.length,
      conversations: seed.conversationIds.length,
      campaigns: seed.campaignIds.length,
      activity: activity.flatMap(event => event?.businessId === businessId ? [{ summary: event.summary, at: event.at }] : []),
    };
  },
});

export const load = mutation({
  args,
  returns: changed,
  handler: async (ctx, { businessId }) => {
    const { user, business } = await requirePermission(ctx, businessId, "settings.manage");
    if (await getSeed(ctx, businessId)) return { changed: false };
    const seed: Seed = {
      businessId, contactIds: [], conversationIds: [], messageIds: [], taskIds: [], conversionIds: [],
      campaignIds: [], templateIds: [], tagIds: [], eventIds: [], statIds: [],
    };
    const now = Date.now();
    const today = dayKey(now, business.timezone);
    const channels = await ensureDemoChannels(ctx, businessId);
    await seedContacts(ctx, seed, business, now, today.slice(5, 7));
    await seedConversations(ctx, seed, channels, user._id, now);
    const campaigns = await seedCampaigns(ctx, businessId, seed.campaignIds);
    await seedTemplates(ctx, businessId, seed.templateIds);
    await seedActivity(ctx, seed, campaigns, now, today);
    await ctx.db.insert("demoSeeds", seed);
    await ctx.db.patch(businessId, { sampleDataLoaded: true, updatedAt: now });
    await audit(ctx, {
      businessId, actorType: "user", actorUserId: user._id, action: "workspace.sample_data_loaded",
      entityType: "business", entityId: businessId, summary: "Loaded sample workspace data.",
    });
    return { changed: true };
  },
});

async function seedContacts(ctx: MutationCtx, seed: Seed, business: Doc<"businesses">, now: number, month: string) {
  for (const phone of samplePhones(business.country)) {
    if (await findContactByPhone(ctx, business._id, phone)) continue;
    const index = seed.contactIds.length;
    const fixture = sampleContact(business.country, business.industry, index, month);
    const { contactId } = await upsertContactByPhone(ctx, {
      businessId: business._id,
      phone,
      defaults: { ...fixture, lastVisitAt: now - ((index * 37) % 181) * DAY },
      source: "sample",
      actor: { type: "system" },
    });
    seed.contactIds.push(contactId);
    if (seed.contactIds.length === sampleContactCount) break;
  }
  if (seed.contactIds.length !== sampleContactCount) {
    fail("CONFLICT", "This workspace has no unused sample phone numbers. Contact support to reset sample data.");
  }

  const service = sampleContact(business.country, business.industry, 0, month).preferredService;
  const tagGroups = [
    { name: "VIP", color: "#8b5cf6", includes: (index: number) => index % 8 === 2 },
    { name: "New lead", color: "#3b82f6", includes: (index: number) => [0, 7].includes(index % 8) },
    { name: "Not visited in 60 days", color: "#f59e0b", includes: (index: number) => (index * 37) % 181 >= 60 },
    { name: service, color: "#14b8a6", includes: (index: number) => index % 3 === 0 },
  ];
  for (const { name, color, includes } of tagGroups) {
    const existing = await ctx.db.query("tags").withIndex("by_business_name", q => q.eq("businessId", seed.businessId).eq("name", name)).first();
    const tagId = existing?._id ?? await ctx.db.insert("tags", { businessId: seed.businessId, name, color, contactCount: 0, createdAt: now });
    if (!existing) seed.tagIds.push(tagId);
    await setTags(ctx, {
      businessId: seed.businessId, contactIds: seed.contactIds.filter((_, index) => includes(index)),
      add: [tagId], actor: { type: "automation" },
    });
  }
}

async function seedConversations(
  ctx: MutationCtx, seed: Seed, channels: Record<"whatsapp" | "sms", Id<"channels">>, userId: string, now: number,
) {
  for (const [index, fixture] of sampleThreads.entries()) {
    const contactId = seed.contactIds[index];
    const { businessId } = seed;
    const channelType = fixture.channel;
    const conversationId = await getOrCreateConversation(ctx, { businessId, contactId, channelType });
    const shared = { businessId, contactId, conversationId, channelId: channels[channelType], channelType, kind: "text" as const };
    const at = now - fixture.ageMinutes * MINUTE;
    seed.conversationIds.push(conversationId);
    seed.messageIds.push(await appendMessage(ctx, {
      ...shared, direction: "inbound", sourceType: "customer", status: "received", body: fixture.inbound, createdAt: at,
    }));
    if (fixture.reply) {
      const sentAt = at + 2 * MINUTE;
      seed.messageIds.push(await appendMessage(ctx, {
        ...shared, direction: "outbound", sourceType: "agent", status: "delivered", body: fixture.reply,
        createdAt: sentAt, sentAt, deliveredAt: sentAt,
      }));
      await ctx.db.patch(conversationId, { firstResponseAt: sentAt, unreadCount: 0, assigneeUserId: userId });
    }
    if (fixture.followUp) {
      const dueAt = now - 15 * MINUTE;
      await ctx.db.patch(conversationId, { followUpAt: dueAt, assigneeUserId: userId });
      seed.taskIds.push(await ctx.db.insert("tasks", {
        businessId, contactId, conversationId, type: "follow_up", title: "Call back about the estimate",
        assigneeUserId: userId, dueAt, status: "open", createdBy: userId, createdAt: at,
      }));
    }
    if (fixture.status === "converted") {
      const convertedAt = at + 3 * MINUTE;
      await ctx.db.patch(conversationId, { status: fixture.status, convertedAt });
      seed.conversionIds.push(await ctx.db.insert("conversions", {
        businessId, contactId, conversationId, type: "booking", reactivation: false,
        markedBy: userId, assigneeUserId: userId, at: convertedAt,
      }));
    }
    if (fixture.status === "closed") await ctx.db.patch(conversationId, { status: fixture.status, closedAt: at + 3 * MINUTE });
  }
}

async function seedActivity(
  ctx: MutationCtx, seed: Seed, campaigns: Id<"campaigns">[], now: number, today: string,
) {
  const { businessId } = seed;
  const [rainyDay, winback] = campaigns;
  const activity = [
    { type: "message.inbound", channel: "sms" as const, summary: "A customer replied to Rainy Day Promo.", contactId: seed.contactIds[0], campaignId: rainyDay },
    { type: "enquiry.created", channel: "whatsapp" as const, summary: "A new lead asked about booking a consultation.", contactId: seed.contactIds[1] },
    { type: "campaign.completed", channel: "sms" as const, summary: "Rainy Day Promo reached 832 contacts by SMS.", campaignId: rainyDay },
    { type: "conversion.recorded", channel: "whatsapp" as const, summary: "A customer booked after a WhatsApp follow-up.", contactId: seed.contactIds[3] },
    { type: "campaign.completed", channel: "whatsapp" as const, summary: "Win back inactive customers reached 301 contacts.", campaignId: winback },
  ];
  for (const [index, entry] of activity.entries()) {
    seed.eventIds.push(await ctx.db.insert("events", {
      ...entry, businessId, at: now - (index + 1) * 15 * MINUTE, source: "sample", showInFeed: true,
    }));
  }

  // Sample aggregates use a separate shard and are removed by ID with the seed.
  for (let daysAgo = 13; daysAgo >= 0; daysAgo--) {
    const day = addDays(today, -daysAgo);
    const isPromo = daysAgo === 9;
    const isWinback = daysAgo === 4;
    const sent = isPromo ? 840 : isWinback ? 310 : 15 + (daysAgo * 17) % 43;
    const delivered = isPromo ? 832 : isWinback ? 301 : sent - 3;
    const replies = isPromo ? 96 : isWinback ? 54 : Math.round(delivered / 9);
    const enquiries = 2 + (daysAgo * 3) % 7;
    const conversions = isPromo ? 21 : isWinback ? 17 : 1 + daysAgo % 4;
    const write = async (metric: string, dim: string, count: number, sum = 0) => {
      if (!count && !sum) return;
      seed.statIds.push(await ctx.db.insert("statsDaily", { businessId, metric, dim, day, shard: -1, count, sum }));
    };
    const metrics = {
      messages_sent: sent, messages_delivered: delivered, replies, enquiries_new: enquiries,
      leads_new: enquiries + 2, conversions, revenue: conversions, opt_outs: isPromo ? 4 : isWinback ? 2 : 0,
      reactivated: isWinback ? conversions : 0,
    };
    for (const [metric, count] of Object.entries(metrics)) {
      const whatsApp = isPromo ? 0 : isWinback ? count : Math.ceil(count * 0.55);
      const amount = metric === "revenue" ? 7_500 : 0;
      await write(metric, ALL_DIM, count, count * amount);
      await write(metric, "channel:whatsapp", whatsApp, whatsApp * amount);
      await write(metric, "channel:sms", count - whatsApp, (count - whatsApp) * amount);
    }
    await write("leads_new", "source:qr", enquiries);
    await write("leads_new", "source:website", 2);
    for (const channel of ["whatsapp", "sms"] as const) {
      await write("enquiries_new", statsDimension("source:qr", { channel }), channel === "whatsapp" ? Math.ceil(enquiries * 0.55) : Math.floor(enquiries * 0.45));
    }
    if (isPromo || isWinback) {
      const channel = isPromo ? "sms" : "whatsapp";
      await write("campaigns_sent", ALL_DIM, 1);
      await write("campaigns_sent", isPromo ? "channel:sms_only" : "channel:whatsapp_then_sms", 1);
      for (const [metric, count] of Object.entries({ messages_sent: sent, messages_delivered: delivered, replies, conversions })) {
        await write(metric, CAMPAIGN_ACTIVITY, count);
        await write(metric, statsDimension(CAMPAIGN_ACTIVITY, { channel }), count);
      }
    }
  }
}

type SampleArtifact = "messages" | "tasks" | "conversions" | "events" | "statsDaily" | "entityStatShards";

async function removeArtifacts(ctx: MutationCtx, businessId: Id<"businesses">, ids: Id<SampleArtifact>[]) {
  for (const id of ids) {
    const row = await ctx.db.get(id);
    if (row?.businessId === businessId) await ctx.db.delete(id);
  }
}

export const clear = mutation({
  args,
  returns: changed,
  handler: async (ctx, { businessId }) => {
    const { user } = await requirePermission(ctx, businessId, "settings.manage");
    const seed = await getSeed(ctx, businessId);
    if (!seed) return { changed: false };

    for (const id of seed.contactIds) {
      const contact = await ctx.db.get(id);
      if (contact?.businessId === businessId && contact.isSample && contact.deletedAt === undefined) {
        await softDeleteContact(ctx, id, { type: "user", userId: user._id });
      }
    }
    await removeArtifacts(ctx, businessId, [
      ...seed.messageIds, ...seed.taskIds, ...seed.conversionIds, ...seed.eventIds, ...seed.statIds,
    ]);
    for (const id of seed.conversationIds) {
      const conversation = await ctx.db.get(id);
      if (!conversation || conversation.businessId !== businessId) continue;
      const [message, task, conversion] = await Promise.all([
        ctx.db.query("messages").withIndex("by_conversation", q => q.eq("conversationId", id)).first(),
        ctx.db.query("tasks").withIndex("by_conversation", q => q.eq("conversationId", id)).first(),
        ctx.db.query("conversions").withIndex("by_contact", q => q.eq("contactId", conversation.contactId)).first(),
      ]);
      if (!message && !task && !conversion) await ctx.db.delete(id);
    }
    for (const id of seed.campaignIds) {
      const campaign = await ctx.db.get(id);
      if (campaign?.businessId !== businessId || campaign.createdBy !== "system") continue;
      const shards = await ctx.db.query("entityStatShards").withIndex("by_entity", q => q.eq("entityType", "campaign").eq("entityId", id)).collect();
      await removeArtifacts(ctx, businessId, shards.map(row => row._id));
      await ctx.db.delete(id);
    }
    await removeUnusedResources(ctx, seed);
    await ctx.db.delete(seed._id);
    await ctx.db.patch(businessId, { sampleDataLoaded: false, updatedAt: Date.now() });
    await audit(ctx, {
      businessId, actorType: "user", actorUserId: user._id, action: "workspace.sample_data_cleared",
      entityType: "business", entityId: businessId, summary: "Cleared sample workspace data.",
    });
    return { changed: true };
  },
});

async function removeUnusedResources(ctx: MutationCtx, seed: Seed) {
  const { businessId } = seed;
  // Keep starter resources adopted by the workspace. A bounded scan favours retaining them if it cannot check every reference.
  const limit = 101;
  const automationLimit = 21;
  const [campaigns, automations, segments] = await Promise.all([
    ctx.db.query("campaigns").withIndex("by_business_created", q => q.eq("businessId", businessId)).take(limit),
    ctx.db.query("automations").withIndex("by_business", q => q.eq("businessId", businessId)).take(automationLimit),
    ctx.db.query("segments").withIndex("by_business", q => q.eq("businessId", businessId)).take(limit),
  ]);
  const versions = await Promise.all(automations.slice(0, automationLimit - 1).map(automation =>
    ctx.db.query("automationVersions").withIndex("by_automation_version", q => q.eq("automationId", automation._id)).take(10),
  ));
  const canCheckAutomations = automations.length < automationLimit && versions.every(rows => rows.length < 10);
  const graphs = automations.map((row, index) => JSON.stringify([row.graph, row.publishedGraph, ...(versions[index] ?? []).map(version => version.graph)]));
  const rules = segments.map(row => JSON.stringify(row));
  function referenced(id: string, sources: string[]) {
    return sources.some(source => source.includes(JSON.stringify(id)));
  }
  for (const id of seed.templateIds) {
    const row = await ctx.db.get(id);
    if (row?.businessId !== businessId || row.lastUsedAt || row.updatedAt !== row.createdAt || row.createdBy !== "system") continue;
    if (campaigns.length === limit || !canCheckAutomations || campaigns.some(c => c.message.templateId === id) || referenced(id, graphs)) continue;
    await ctx.db.delete(id);
  }
  for (const id of seed.tagIds) {
    const row = await ctx.db.get(id);
    if (row?.businessId !== businessId || row.contactCount > 0) continue;
    if (!canCheckAutomations || segments.length === limit || referenced(id, graphs) || referenced(id, rules)) continue;
    await ctx.db.delete(id);
  }
}