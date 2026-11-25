import {
  docValidator,
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server";
import { v } from "convex/values";
import { query } from "../_generated/server";
import { requireContact } from "../core/contacts";
import { requirePermission } from "../core/tenancy";
import schema from "../schema";
import { businessId, contactId } from "./lib";

const args = { businessId, contactId };
const pageArgs = { ...args, paginationOpts: paginationOptsValidator };
const label = v.object({ id: v.string(), name: v.string() });

export const settings = query({
  args: { businessId },
  returns: v.object({
    consentSources: v.array(v.string()),
    branches: v.array(label),
  }),
  handler: async (ctx, { businessId }) => {
    await requirePermission(ctx, businessId, "contacts.view");
    const [settings, branches] = await Promise.all([
      ctx.db
        .query("businessSettings")
        .withIndex("by_business", (q) => q.eq("businessId", businessId))
        .unique(),
      ctx.db
        .query("branches")
        .withIndex("by_business", (q) => q.eq("businessId", businessId))
        .collect(),
    ]);
    return {
      consentSources: settings?.consent.consentSources ?? ["manual"],
      branches: branches
        .filter((branch) => branch.archivedAt === undefined)
        .map((branch) => ({ id: branch._id, name: branch.name })),
    };
  },
});

export const messages = query({
  args: pageArgs,
  returns: paginationResultValidator(
    docValidator("messages", schema.tables.messages),
  ),
  handler: async (ctx, { businessId, contactId, paginationOpts }) => {
    await requirePermission(ctx, businessId, "inbox.manage");
    await requireContact(ctx, contactId, businessId);
    const conversation = await ctx.db
      .query("conversations")
      .withIndex("by_business_contact", (q) =>
        q.eq("businessId", businessId).eq("contactId", contactId),
      )
      .first();
    if (!conversation) return { page: [], isDone: true, continueCursor: "" };
    return ctx.db
      .query("messages")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", conversation._id),
      )
      .filter((q) =>
        q.and(
          q.eq(q.field("businessId"), businessId),
          q.eq(q.field("contactId"), contactId),
        ),
      )
      .order("desc")
      .paginate({
        ...paginationOpts,
        numItems: Math.min(paginationOpts.numItems, 50),
      });
  },
});

export const tasks = query({
  args: pageArgs,
  returns: paginationResultValidator(
    docValidator("tasks", schema.tables.tasks),
  ),
  handler: async (ctx, { businessId, contactId, paginationOpts }) => {
    await requirePermission(ctx, businessId, "contacts.view");
    await requireContact(ctx, contactId, businessId);
    return ctx.db
      .query("tasks")
      .withIndex("by_contact", (q) => q.eq("contactId", contactId))
      .filter((q) => q.eq(q.field("businessId"), businessId))
      .order("desc")
      .paginate({
        ...paginationOpts,
        numItems: Math.min(paginationOpts.numItems, 50),
      });
  },
});

export const historyLabels = query({
  args,
  returns: v.object({ campaigns: v.array(label), automations: v.array(label) }),
  handler: async (ctx, { businessId, contactId }) => {
    await requirePermission(ctx, businessId, "contacts.view");
    await requireContact(ctx, contactId, businessId);
    const [recipients, runs] = await Promise.all([
      ctx.db
        .query("campaignRecipients")
        .withIndex("by_contact", (q) => q.eq("contactId", contactId))
        .order("desc")
        .take(50),
      ctx.db
        .query("automationRuns")
        .withIndex("by_contact_status", (q) => q.eq("contactId", contactId))
        .order("desc")
        .take(50),
    ]);
    const [campaigns, automations] = await Promise.all([
      Promise.all(
        [
          ...new Set(
            recipients
              .filter((row) => row.businessId === businessId)
              .map((row) => row.campaignId),
          ),
        ].map((id) => ctx.db.get(id)),
      ),
      Promise.all(
        [
          ...new Set(
            runs
              .filter((row) => row.businessId === businessId)
              .map((row) => row.automationId),
          ),
        ].map((id) => ctx.db.get(id)),
      ),
    ]);
    return {
      campaigns: campaigns.flatMap((row) =>
        row?.businessId === businessId ? [{ id: row._id, name: row.name }] : [],
      ),
      automations: automations.flatMap((row) =>
        row?.businessId === businessId ? [{ id: row._id, name: row.name }] : [],
      ),
    };
  },
});
