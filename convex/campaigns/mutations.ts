import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, type MutationCtx } from "../_generated/server";
import { requireContact, upsertContactByPhone } from "../core/contacts";
import { notifyTeam } from "../core/hooks";
import { audit, can, requirePermission } from "../core/tenancy";
import { fail } from "../lib/errors";
import { normalizePhone } from "../lib/phone";
import { SECOND } from "../lib/time";
import { enqueueMessage, readMessagingSettings } from "../messaging/lib";
import { campaignGoal, lit } from "../schema/_shared";
import { beginSending } from "./internal";
import {
  DEFAULT_FALLBACK_MINUTES, GOAL_LABELS, loadPlanContext, MAX_DRAFT_CONTACTS, releaseCampaignCredits, sendArgsFor,
  STRATEGY_CHANNELS, validateForLaunch, validateSchedule, type Campaign,
} from "./lib";

// Spec §7.5. Drafts `[campaigns.manage]`; launch/schedule/cancel `[campaigns.send]`; approve/reject `[campaigns.approve]`.

const strategy = lit("whatsapp_only", "sms_only", "whatsapp_then_sms", "sms_then_whatsapp");
const audience = v.object({ type: lit("segment", "contacts", "upload"), segmentId: v.optional(v.id("segments")), importId: v.optional(v.id("imports")) });
const messagePatch = v.object({
  templateId: v.optional(v.union(v.id("templates"), v.null())), body: v.optional(v.string()), smsBody: v.optional(v.union(v.string(), v.null())),
  variableDefaults: v.optional(v.record(v.string(), v.string())),
  cta: v.optional(v.union(v.object({ label: v.string(), url: v.string() }), v.null())),
  mediaStorageId: v.optional(v.union(v.id("_storage"), v.null())),
});
const TEST_COOLDOWN_MS = 30 * SECOND;

async function requireCampaign(ctx: MutationCtx, businessId: Id<"businesses">, campaignId: Id<"campaigns">) {
  const campaign = await ctx.db.get(campaignId);
  if (!campaign || campaign.businessId !== businessId) fail("NOT_FOUND", "This campaign no longer exists.");
  return campaign;
}

function requireDraft(campaign: Campaign) {
  if (campaign.status !== "draft") fail("CONFLICT", "Only draft campaigns can be changed. Duplicate it to make changes.");
}

async function checkReferences(ctx: MutationCtx, businessId: Id<"businesses">, refs: { segmentId?: Id<"segments">; templateId?: Id<"templates"> | null }) {
  if (refs.segmentId) {
    const segment = await ctx.db.get(refs.segmentId);
    if (!segment || segment.businessId !== businessId || segment.archivedAt !== undefined) fail("NOT_FOUND", "This segment is no longer available.");
  }
  if (refs.templateId) {
    const template = await ctx.db.get(refs.templateId);
    if (!template || template.businessId !== businessId || template.status === "archived" || template.status === "rejected") {
      fail("VALIDATION", "Choose a template that is approved or awaiting approval.", { field: "templateId" });
    }
  }
}

function validUrl(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

async function setContacts(ctx: MutationCtx, campaign: Pick<Campaign, "_id" | "businessId">, contactIds: Id<"contacts">[]) {
  const unique = [...new Set(contactIds)];
  if (unique.length > MAX_DRAFT_CONTACTS) fail("VALIDATION", `Choose at most ${MAX_DRAFT_CONTACTS} contacts, or use a segment.`, { field: "contactIds" });
  const existing = await ctx.db.query("campaignRecipients").withIndex("by_campaign_contact", q => q.eq("campaignId", campaign._id)).take(MAX_DRAFT_CONTACTS + 1);
  for (const row of existing) if (!unique.includes(row.contactId)) await ctx.db.delete(row._id);
  const kept = new Set(existing.map(row => row.contactId));
  const now = Date.now();
  for (const contactId of unique) {
    if (kept.has(contactId)) continue;
    const contact = await requireContact(ctx, contactId, campaign.businessId);
    await ctx.db.insert("campaignRecipients", { businessId: campaign.businessId, campaignId: campaign._id, contactId, phone: contact.phone, status: "pending", updatedAt: now });
  }
  return unique.length;
}

async function insertDraft(ctx: MutationCtx, args: { businessId: Id<"businesses">; createdBy: string; goal: Campaign["goal"]; name?: string; base?: Campaign }) {
  const business = (await ctx.db.get(args.businessId))!;
  const now = Date.now();
  const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: business.timezone }).format(now);
  const base = args.base;
  return ctx.db.insert("campaigns", {
    businessId: args.businessId, name: (args.name ?? `${GOAL_LABELS[args.goal]} – ${date}`).slice(0, 80), description: base?.description, goal: args.goal,
    status: "draft", builderStep: base ? base.builderStep : 1,
    audience: base ? { type: base.audience.type, segmentId: base.audience.segmentId, importId: base.audience.importId } : { type: "segment" },
    channelStrategy: base?.channelStrategy ?? "whatsapp_then_sms", whatsappChannelId: base?.whatsappChannelId, smsChannelId: base?.smsChannelId,
    fallbackAfterMinutes: base?.fallbackAfterMinutes ?? DEFAULT_FALLBACK_MINUTES,
    message: base?.message ?? { body: "", variableDefaults: {} },
    confirmations: { consent: false, smsOptOut: false }, creditsReserved: 0, createdBy: args.createdBy, createdAt: now, updatedAt: now,
  });
}

export const create = mutation({
  args: { businessId: v.id("businesses"), goal: campaignGoal, name: v.optional(v.string()), segmentId: v.optional(v.id("segments")), templateId: v.optional(v.id("templates")) },
  returns: v.id("campaigns"),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(ctx, args.businessId, "campaigns.manage");
    await checkReferences(ctx, args.businessId, args);
    const id = await insertDraft(ctx, { businessId: args.businessId, createdBy: user._id, goal: args.goal, name: args.name?.trim() || undefined });
    if (args.segmentId || args.templateId) {
      const campaign = (await ctx.db.get(id))!;
      await ctx.db.patch(id, {
        ...(args.segmentId ? { audience: { type: "segment" as const, segmentId: args.segmentId } } : {}),
        ...(args.templateId ? { message: { ...campaign.message, templateId: args.templateId } } : {}),
      });
    }
    return id;
  },
});

/** Shared by authenticated mutations and permission-checked scheduled contact selections. */
export async function draftForContacts(ctx: MutationCtx, businessId: Id<"businesses">, createdBy: string, contactIds: Id<"contacts">[], goal: Campaign["goal"] = "promo") {
  if (contactIds.length === 0) fail("VALIDATION", "Choose at least one contact.", { field: "contactIds" });
  const id = await insertDraft(ctx, { businessId, createdBy, goal });
  const count = await setContacts(ctx, { _id: id, businessId }, contactIds);
  await ctx.db.patch(id, { audience: { type: "contacts", contactCount: count }, builderStep: 2 });
  return id;
}

/** Selected contacts (≤ 1,000) → a draft with audience "contacts" (deep link for large selections, §5.11). */
export const createDraftForContacts = mutation({
  args: { businessId: v.id("businesses"), contactIds: v.array(v.id("contacts")), goal: v.optional(campaignGoal) },
  returns: v.id("campaigns"),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(ctx, args.businessId, "campaigns.manage");
    return draftForContacts(ctx, args.businessId, user._id, args.contactIds, args.goal);
  },
});

/** Builder autosave. Changing the message or channels clears the test send (a new test is required before launch). */
export const update = mutation({
  args: {
    businessId: v.id("businesses"), campaignId: v.id("campaigns"),
    name: v.optional(v.string()), description: v.optional(v.string()), goal: v.optional(campaignGoal), builderStep: v.optional(v.number()),
    audience: v.optional(audience), contactIds: v.optional(v.array(v.id("contacts"))),
    channelStrategy: v.optional(strategy), fallbackAfterMinutes: v.optional(v.number()), message: v.optional(messagePatch),
    confirmations: v.optional(v.object({ consent: v.boolean(), smsOptOut: v.boolean() })),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.businessId, "campaigns.manage");
    const campaign = await requireCampaign(ctx, args.businessId, args.campaignId);
    requireDraft(campaign);
    await checkReferences(ctx, args.businessId, { segmentId: args.audience?.segmentId, templateId: args.message?.templateId });
    const patch: Partial<Campaign> = { updatedAt: Date.now() };
    if (args.name !== undefined) {
      if (!args.name.trim() || args.name.length > 80) fail("VALIDATION", "Give the campaign a name of up to 80 characters.", { field: "name" });
      patch.name = args.name.trim();
    }
    if (args.description !== undefined) patch.description = args.description.trim() || undefined;
    if (args.goal) patch.goal = args.goal;
    if (args.builderStep !== undefined) patch.builderStep = Math.max(1, Math.min(6, Math.round(args.builderStep)));
    if (args.fallbackAfterMinutes !== undefined) {
      if (!Number.isInteger(args.fallbackAfterMinutes) || args.fallbackAfterMinutes < 5 || args.fallbackAfterMinutes > 7 * 24 * 60) {
        fail("VALIDATION", "Fallback delay must be between 5 minutes and 7 days.", { field: "fallbackAfterMinutes" });
      }
      patch.fallbackAfterMinutes = args.fallbackAfterMinutes;
    }
    if (args.audience) patch.audience = { ...args.audience, contactCount: campaign.audience.contactCount };
    if (args.contactIds) {
      if ((args.audience?.type ?? campaign.audience.type) !== "contacts") fail("VALIDATION", "Contacts can only be chosen for a contacts audience.", { field: "contactIds" });
      patch.audience = { ...(patch.audience ?? campaign.audience), type: "contacts", contactCount: await setContacts(ctx, campaign, args.contactIds) };
    }
    let messageChanged = false;
    if (args.channelStrategy && args.channelStrategy !== campaign.channelStrategy) {
      patch.channelStrategy = args.channelStrategy;
      messageChanged = true;
    }
    if (args.message) {
      const { templateId, smsBody, cta, mediaStorageId, body, variableDefaults } = args.message;
      if (cta && (!cta.label.trim() || !validUrl(cta.url))) fail("VALIDATION", "Add a button label and a full link starting with https://.", { field: "cta" });
      if (body !== undefined && body.length > 4_096) fail("VALIDATION", "This message is too long.", { field: "body" });
      patch.message = {
        ...campaign.message,
        ...(body !== undefined ? { body } : {}),
        ...(variableDefaults ? { variableDefaults } : {}),
        ...(templateId !== undefined ? { templateId: templateId ?? undefined } : {}),
        ...(smsBody !== undefined ? { smsBody: smsBody ?? undefined } : {}),
        ...(cta !== undefined ? { cta: cta ?? undefined } : {}),
        ...(mediaStorageId !== undefined ? { mediaStorageId: mediaStorageId ?? undefined } : {}),
      };
      messageChanged = true;
    }
    if (messageChanged) patch.test = undefined;
    if (args.confirmations) patch.confirmations = args.confirmations;
    await ctx.db.patch(campaign._id, patch);
    return null;
  },
});

/** Test message to the member's own or a team number on the campaign's first channel (consent checks skipped, not counted in stats). */
export const sendTest = mutation({
  args: { businessId: v.id("businesses"), campaignId: v.id("campaigns"), phone: v.string() },
  returns: v.object({ messageId: v.id("messages") }),
  handler: async (ctx, args) => {
    const { user, business } = await requirePermission(ctx, args.businessId, "campaigns.manage");
    const campaign = await requireCampaign(ctx, args.businessId, args.campaignId);
    requireDraft(campaign);
    if (campaign.test && Date.now() - campaign.test.sentAt < TEST_COOLDOWN_MS) fail("RATE_LIMITED", "Wait a few seconds before sending another test.", { retryAfter: TEST_COOLDOWN_MS });
    const normalized = normalizePhone(args.phone, business.country);
    if (!normalized) fail("VALIDATION", "Enter a valid phone number, including the country code for international numbers.", { field: "phone" });
    const { contactId } = await upsertContactByPhone(ctx, {
      businessId: args.businessId, phone: normalized.phone, source: "manual", sourceDetail: "campaign_test",
      actor: { type: "user", userId: user._id }, defaults: { firstName: user.name.split(" ")[0] || undefined, lifecycleStage: "lead" },
    });
    const plan = await loadPlanContext(ctx, campaign);
    const channel = STRATEGY_CHANNELS[campaign.channelStrategy][0];
    const result = await enqueueMessage(ctx, {
      ...(await sendArgsFor(ctx, plan, contactId, channel)), source: { type: "agent", userId: user._id }, isTest: true,
    });
    if (!result.ok) fail("SEND_BLOCKED", "The test message couldn't be sent.", { reason: result.reason });
    await ctx.db.patch(campaign._id, { test: { sentAt: Date.now(), toPhone: normalized.phone, messageId: result.messageId } });
    return { messageId: result.messageId };
  },
});

async function launchOrSchedule(ctx: MutationCtx, campaign: Campaign, userId: string, scheduledAt: number | undefined, approvedBy?: string) {
  const { plan, estimate } = await validateForLaunch(ctx, campaign);
  if (scheduledAt === undefined) {
    await beginSending(ctx, { ...campaign, approvedBy: approvedBy ?? campaign.approvedBy }, plan, estimate, userId);
    if (approvedBy) await ctx.db.patch(campaign._id, { approvedBy });
    return;
  }
  validateSchedule(scheduledAt, plan);
  const { exact, ...stored } = estimate;
  void exact;
  await ctx.db.patch(campaign._id, { status: "scheduled", scheduledAt, estimate: stored, approvedBy: approvedBy ?? campaign.approvedBy, updatedAt: Date.now() });
  await ctx.scheduler.runAt(scheduledAt, internal.campaigns.internal.launchScheduled, { campaignId: campaign._id, scheduledAt });
  await audit(ctx, {
    businessId: campaign.businessId, actorType: "user", actorUserId: userId, action: "campaign.scheduled", entityType: "campaign",
    entityId: campaign._id, summary: `Scheduled campaign "${campaign.name}".`, metadata: { scheduledAt },
  });
}

async function requireLauncher(ctx: MutationCtx, businessId: Id<"businesses">, member: Doc<"businessMembers">) {
  const settings = await readMessagingSettings(ctx, businessId);
  if (settings.messaging.requireCampaignApproval && !can(member.role, "campaigns.approve")) {
    fail("FORBIDDEN", "Campaigns need approval before sending. Submit it for approval instead.", { permission: "campaigns.approve" });
  }
}

/** Send now (`scheduledAt` omitted) or schedule. With approval required, members without `campaigns.approve` must submit instead. */
export const launch = mutation({
  args: { businessId: v.id("businesses"), campaignId: v.id("campaigns"), scheduledAt: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user, member } = await requirePermission(ctx, args.businessId, "campaigns.send");
    await requireLauncher(ctx, args.businessId, member);
    const campaign = await requireCampaign(ctx, args.businessId, args.campaignId);
    requireDraft(campaign);
    await launchOrSchedule(ctx, campaign, user._id, args.scheduledAt);
    return null;
  },
});

export const submitForApproval = mutation({
  args: { businessId: v.id("businesses"), campaignId: v.id("campaigns"), scheduledAt: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.businessId, "campaigns.manage");
    const campaign = await requireCampaign(ctx, args.businessId, args.campaignId);
    requireDraft(campaign);
    const { plan } = await validateForLaunch(ctx, campaign);
    if (args.scheduledAt !== undefined) validateSchedule(args.scheduledAt, plan);
    await ctx.db.patch(campaign._id, { status: "pending_approval", scheduledAt: args.scheduledAt, failureDetail: undefined, updatedAt: Date.now() });
    await notifyTeam(ctx, {
      businessId: campaign.businessId, to: { permission: "campaigns.approve" }, type: "campaign_needs_approval",
      title: `"${campaign.name}" needs approval`, href: `/dashboard/campaigns/${campaign._id}`, severity: "info",
    });
    return null;
  },
});

/** Approver sends (or schedules, when a time was requested and is still ahead) a pending campaign. */
export const approve = mutation({
  args: { businessId: v.id("businesses"), campaignId: v.id("campaigns") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(ctx, args.businessId, "campaigns.approve");
    const campaign = await requireCampaign(ctx, args.businessId, args.campaignId);
    if (campaign.status !== "pending_approval") fail("CONFLICT", "This campaign isn't waiting for approval.");
    const scheduledAt = campaign.scheduledAt !== undefined && campaign.scheduledAt > Date.now() ? campaign.scheduledAt : undefined;
    await launchOrSchedule(ctx, { ...campaign, status: "draft" }, user._id, scheduledAt, user._id);
    return null;
  },
});

export const reject = mutation({
  args: { businessId: v.id("businesses"), campaignId: v.id("campaigns"), reason: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requirePermission(ctx, args.businessId, "campaigns.approve");
    const campaign = await requireCampaign(ctx, args.businessId, args.campaignId);
    if (campaign.status !== "pending_approval") fail("CONFLICT", "This campaign isn't waiting for approval.");
    await ctx.db.patch(campaign._id, { status: "draft", failureDetail: args.reason.trim().slice(0, 500) || "Changes requested.", updatedAt: Date.now() });
    return null;
  },
});

/** Cancels a scheduled or running campaign. Messages already sent are unaffected; queued ones are stopped before sending. */
export const cancel = mutation({
  args: { businessId: v.id("businesses"), campaignId: v.id("campaigns") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(ctx, args.businessId, "campaigns.send");
    const campaign = await requireCampaign(ctx, args.businessId, args.campaignId);
    if (campaign.status !== "scheduled" && campaign.status !== "running" && campaign.status !== "pending_approval") {
      fail("CONFLICT", "Only scheduled, running or pending campaigns can be cancelled.");
    }
    await ctx.db.patch(campaign._id, { status: "cancelled", completedAt: Date.now(), updatedAt: Date.now() });
    await releaseCampaignCredits(ctx, campaign);
    await ctx.scheduler.runAfter(0, internal.campaigns.internal.cancelPending, { campaignId: campaign._id });
    await audit(ctx, {
      businessId: campaign.businessId, actorType: "user", actorUserId: user._id, action: "campaign.cancelled", entityType: "campaign",
      entityId: campaign._id, summary: `Cancelled campaign "${campaign.name}".`,
    });
    return null;
  },
});

export const duplicate = mutation({
  args: { businessId: v.id("businesses"), campaignId: v.id("campaigns") },
  returns: v.id("campaigns"),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(ctx, args.businessId, "campaigns.manage");
    const campaign = await requireCampaign(ctx, args.businessId, args.campaignId);
    const id = await insertDraft(ctx, { businessId: args.businessId, createdBy: user._id, goal: campaign.goal, name: `Copy of ${campaign.name}`, base: campaign });
    if (campaign.audience.type === "contacts") {
      const rows = await ctx.db.query("campaignRecipients").withIndex("by_campaign_contact", q => q.eq("campaignId", campaign._id)).take(MAX_DRAFT_CONTACTS + 1);
      if (rows.length > MAX_DRAFT_CONTACTS) fail("VALIDATION", "This audience is too large to copy. Save it as a segment first.");
      const count = await setContacts(ctx, { _id: id, businessId: args.businessId }, rows.map(row => row.contactId));
      await ctx.db.patch(id, { audience: { type: "contacts", contactCount: count } });
    }
    return id;
  },
});

/** Deletes a draft (and its chosen contacts). */
export const remove = mutation({
  args: { businessId: v.id("businesses"), campaignId: v.id("campaigns") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user } = await requirePermission(ctx, args.businessId, "campaigns.manage");
    const campaign = await requireCampaign(ctx, args.businessId, args.campaignId);
    requireDraft(campaign);
    await audit(ctx, { businessId: args.businessId, actorType: "user", actorUserId: user._id, action: "campaign.deleted", entityType: "campaign", entityId: campaign._id, summary: `Deleted draft campaign “${campaign.name}”.` });
    const rows = await ctx.db.query("campaignRecipients").withIndex("by_campaign_contact", q => q.eq("campaignId", campaign._id)).take(MAX_DRAFT_CONTACTS + 1);
    for (const row of rows) await ctx.db.delete(row._id);
    await ctx.db.delete(campaign._id);
    return null;
  },
});
