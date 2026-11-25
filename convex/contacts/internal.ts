import { v, type Infer, type ObjectType } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import { requirePermission, findActiveMember, can } from "../core/tenancy";
import type { Permission } from "../core/permissions";
import {
  requireContact,
  setTags,
  optOutContact,
  softDeleteContact,
} from "../core/contacts";
import { notify } from "../notifications/lib";
import { businessId, selection, contactPage } from "./lib";
import { lit } from "../schema/_shared";
import {
  addContactBatch,
  clearContactMemberships,
} from "../segments/mutations";
import { draftForContacts } from "../campaigns/mutations";
import { MAX_DRAFT_CONTACTS } from "../campaigns/lib";
import { fail } from "../lib/errors";

const operation = v.union(
  v.object({ type: lit("addTag", "removeTag"), tagId: v.id("tags") }),
  v.object({ type: v.literal("addToSegment"), segmentId: v.id("segments") }),
  v.object({ type: lit("optOut", "delete", "campaign", "export") }),
);
export const bulkArgs = { businessId, selection, action: operation };
const state = {
  ...bulkArgs,
  userId: v.string(),
  cursor: v.union(v.string(), v.null()),
  processed: v.number(),
  campaignContacts: v.optional(v.array(v.id("contacts"))),
};
type Operation = Infer<typeof operation>;
type BulkState = ObjectType<typeof state>;
export const bulkResult = v.object({
  processed: v.number(),
  queued: v.boolean(),
  campaignId: v.optional(v.id("campaigns")),
  exportId: v.optional(v.id("contactExports")),
});
function permission(action: Operation): Permission {
  switch (action.type) {
    case "delete":
      return "contacts.delete";
    case "export":
      return "contacts.export";
    case "campaign":
    case "addToSegment":
      return "campaigns.manage";
    default:
      return "contacts.edit";
  }
}
async function selected(
  ctx: MutationCtx,
  business: Doc<"businesses">,
  s: Infer<typeof selection>,
  cursor: string | null,
) {
  if ("filters" in s)
    return contactPage(ctx, business, s.filters, { cursor, numItems: 200 });
  const ids = s.ids,
    offset = Number(cursor ?? 0);
  const page = await Promise.all(
    ids
      .slice(offset, offset + 200)
      .map((id) => requireContact(ctx, id, business._id)),
  );
  return {
    page,
    isDone: offset + 200 >= ids.length,
    continueCursor: String(offset + 200),
  };
}
async function apply(ctx: MutationCtx, s: BulkState, ids: Id<"contacts">[]) {
  const { action, businessId, userId } = s;
  const actor = { type: "user" as const, userId };
  switch (action.type) {
    case "addTag":
    case "removeTag":
      return setTags(ctx, {
        businessId,
        contactIds: ids,
        ...(action.type === "addTag"
          ? { add: [action.tagId] }
          : { remove: [action.tagId] }),
        actor,
      });
    case "addToSegment":
      return addContactBatch(ctx, businessId, action.segmentId, ids);
    case "optOut":
      for (const contactId of ids)
        await optOutContact(ctx, {
          contactId,
          channel: "all",
          reason: "manual",
          actor,
        });
      return;
    case "delete":
      for (const contactId of ids) {
        await clearContactMemberships(ctx, businessId, contactId);
        await softDeleteContact(ctx, contactId, actor);
      }
      return;
  }
}
async function runPage(
  ctx: MutationCtx,
  business: Doc<"businesses">,
  s: BulkState,
): Promise<Infer<typeof bulkResult>> {
  const page = await selected(ctx, business, s.selection, s.cursor);
  const ids = page.page.map((c) => c._id);
  const processed = s.processed + ids.length;
  let campaignContacts: Id<"contacts">[] | undefined;
  if (s.action.type === "campaign") {
    if (processed > MAX_DRAFT_CONTACTS)
      fail(
        "VALIDATION",
        `Use a segment for audiences over ${MAX_DRAFT_CONTACTS} contacts.`,
      );
    campaignContacts = [...(s.campaignContacts ?? []), ...ids];
    if (page.isDone) {
      const campaignId = await draftForContacts(
        ctx,
        business._id,
        s.userId,
        campaignContacts,
      );
      return { processed, queued: false, campaignId };
    }
  } else await apply(ctx, s, ids);
  if (!page.isDone)
    await ctx.scheduler.runAfter(0, internal.contacts.internal.bulkJob, {
      ...s,
      cursor: page.continueCursor,
      processed,
      campaignContacts,
    });
  return { processed, queued: !page.isDone };
}
export async function startBulk(
  ctx: MutationCtx,
  a: ObjectType<typeof bulkArgs>,
): Promise<Infer<typeof bulkResult>> {
  const { user, business } = await requirePermission(
    ctx,
    a.businessId,
    permission(a.action),
  );
  const selection =
    "ids" in a.selection ? { ids: [...new Set(a.selection.ids)] } : a.selection;
  if (a.action.type === "export") {
    const exportId = await ctx.db.insert("contactExports", {
      businessId: a.businessId,
      userId: user._id,
      status: "pending",
    });
    await ctx.scheduler.runAfter(0, internal.contacts.actions.queuedExport, {
      businessId: a.businessId,
      selection,
      jobId: exportId,
    });
    return { processed: 0, queued: true, exportId };
  }
  if (
    a.action.type === "campaign" &&
    "ids" in selection &&
    selection.ids.length > MAX_DRAFT_CONTACTS
  )
    fail(
      "VALIDATION",
      `Use a segment for audiences over ${MAX_DRAFT_CONTACTS} contacts.`,
    );
  return runPage(ctx, business, {
    ...a,
    selection,
    userId: user._id,
    cursor: null,
    processed: 0,
  });
}
export const applyPage = internalMutation({
  args: state,
  returns: v.union(bulkResult, v.null()),
  handler: async (ctx, s) => {
    const member = await findActiveMember(ctx, s.businessId, s.userId);
    const business = await ctx.db.get(s.businessId);
    if (!member || !business || !can(member.role, permission(s.action)))
      return null;
    return runPage(ctx, business, s);
  },
});
export const bulkJob = internalMutation({
  args: state,
  returns: v.null(),
  handler: async (ctx, s) => {
    const to = { userIds: [s.userId] };
    try {
      const outcome: Infer<typeof bulkResult> | null = await ctx.runMutation(
        internal.contacts.internal.applyPage,
        s,
      );
      if (outcome && !outcome.queued)
        await notify(ctx, {
          businessId: s.businessId,
          to,
          type: "contacts_bulk_completed",
          title: outcome.campaignId
            ? "Campaign draft ready"
            : `Updated ${outcome.processed} contacts`,
          href: outcome.campaignId
            ? `/dashboard/campaigns/${outcome.campaignId}/edit`
            : "/dashboard/contacts",
        });
    } catch {
      await notify(ctx, {
        businessId: s.businessId,
        to,
        type: "contacts_bulk_completed",
        severity: "warning",
        title:
          s.action.type === "campaign"
            ? "Campaign draft could not be created"
            : `Bulk action stopped after ${s.processed} contacts`,
        href: "/dashboard/contacts",
      });
    }
    return null;
  },
});
