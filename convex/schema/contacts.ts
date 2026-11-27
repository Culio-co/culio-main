import { defineTable } from "convex/server";
import { v } from "convex/values";
import {
  channelType, consentStatus, fieldValue, leadSource, leadTemperature, lifecycleStage, lit, nullableUserId, userId,
} from "./_shared";

// Spec §4.2. Owned by Agent B after G0.
export const contactsTables = {
  contacts: defineTable({
    businessId: v.id("businesses"), phone: v.string(), phoneCountry: v.optional(v.string()),
    firstName: v.optional(v.string()), lastName: v.optional(v.string()), email: v.optional(v.string()),
    searchText: v.string(), // lower-case "first last phone email"
    whatsapp: lit("unknown", "yes", "no"), sms: lit("unknown", "yes", "no"),
    tagIds: v.array(v.id("tags")), // denormalised; contactTags is the lookup
    lifecycleStage, leadTemperature: v.optional(leadTemperature),
    ownerUserId: nullableUserId, branchId: v.optional(v.id("branches")),
    source: leadSource, sourceDetail: v.optional(v.string()), // capture link id, import id, campaign id …
    consent: v.object({ status: consentStatus, source: v.optional(v.string()), capturedAt: v.optional(v.number()) }),
    optOut: v.object({ whatsapp: v.optional(v.number()), sms: v.optional(v.number()) }),
    preferredService: v.optional(v.string()), birthday: v.optional(v.string()), // "MM-DD"
    leadDate: v.optional(v.string()), leadBudget: v.optional(v.string()),
    lastVisitAt: v.optional(v.number()), lastInteractionAt: v.optional(v.number()), lastInboundAt: v.optional(v.number()),
    lastCampaignId: v.optional(v.id("campaigns")), lastCampaignAt: v.optional(v.number()),
    customFields: v.record(v.string(), fieldValue),
    isSample: v.boolean(), deletedAt: v.optional(v.number()), createdAt: v.number(), updatedAt: v.number(),
  }).index("by_business_phone", ["businessId", "phone"])
    .index("by_business_active_created", ["businessId", "deletedAt", "createdAt"])
    .index("by_business_setup", ["businessId", "isSample", "deletedAt"])
    .index("by_business_created", ["businessId", "createdAt"])
    .index("by_business_interaction", ["businessId", "lastInteractionAt"])
    .index("by_business_lifecycle", ["businessId", "lifecycleStage"])
    .index("by_business_owner", ["businessId", "ownerUserId"])
    .index("by_business_source", ["businessId", "source"])
    .searchIndex("search", { searchField: "searchText", filterFields: ["businessId"] }),

  tags: defineTable({
    businessId: v.id("businesses"), name: v.string(), color: v.string(),
    contactCount: v.number(), createdAt: v.number(),
  }).index("by_business_name", ["businessId", "name"]),
  contactTags: defineTable({ businessId: v.id("businesses"), contactId: v.id("contacts"), tagId: v.id("tags") })
    .index("by_tag", ["tagId"]).index("by_contact", ["contactId"]),

  contactExports: defineTable({
    businessId: v.id("businesses"), userId, status: lit("pending", "ready", "failed"),
    file: v.optional(v.id("_storage")), count: v.optional(v.number()), expiresAt: v.optional(v.number()),
  }),

  contactNotes: defineTable({
    businessId: v.id("businesses"), contactId: v.id("contacts"), authorUserId: userId,
    body: v.string(), createdAt: v.number(),
  }).index("by_contact", ["contactId", "createdAt"]),

  tasks: defineTable({
    businessId: v.id("businesses"), type: lit("follow_up", "task"), title: v.string(), note: v.optional(v.string()),
    contactId: v.optional(v.id("contacts")), conversationId: v.optional(v.id("conversations")),
    assigneeUserId: userId, dueAt: v.number(), status: lit("open", "done"),
    createdBy: v.union(userId, v.literal("automation")), completedAt: v.optional(v.number()), dueNotifiedAt: v.optional(v.number()), createdAt: v.number(),
  }).index("by_business_status_due", ["businessId", "status", "dueAt"])
    .index("by_assignee_status_due", ["businessId", "assigneeUserId", "status", "dueAt"])
    .index("by_contact", ["contactId"]).index("by_conversation", ["conversationId"])
    .index("by_conversation_type_status_due", ["conversationId", "type", "status", "dueAt"])
    .index("by_pending_due", ["type", "status", "dueNotifiedAt", "dueAt"]),

  contactImportUploads: defineTable({
    businessId: v.id("businesses"), createdBy: userId, size: v.number(), sha256: v.string(), expiresAt: v.number(),
  }),

  imports: defineTable({
    businessId: v.id("businesses"), createdBy: userId, fileStorageId: v.id("_storage"), fileName: v.string(),
    status: lit("uploaded", "parsing", "mapping", "analyzing", "ready", "importing", "completed", "failed", "cancelled"),
    headers: v.array(v.string()),
    mapping: v.array(v.object({ column: v.number(), field: v.string() })), // column index → field key
    consentChoice: v.optional(consentStatus), tagIds: v.array(v.id("tags")),
    duplicateStrategy: lit("skip", "update", "overwrite"),
    counts: v.object({
      total: v.number(), valid: v.number(), invalid: v.number(), duplicatesInFile: v.number(),
      duplicatesExisting: v.number(), noConsent: v.number(), optedOut: v.number(),
      imported: v.number(), updated: v.number(), skipped: v.number(),
    }),
    error: v.optional(v.string()), createdAt: v.number(), completedAt: v.optional(v.number()),
    dateFormat: v.optional(lit("iso", "dmy", "mdy")), newContacts: v.optional(v.number()), processed: v.optional(v.number()),
    campaignList: v.optional(v.boolean()), segmentId: v.optional(v.id("segments")),
  }).index("by_business", ["businessId", "createdAt"]).index("by_file", ["fileStorageId"]),
  importRows: defineTable({
    importId: v.id("imports"), rowIndex: v.number(), cells: v.array(v.string()), phone: v.optional(v.string()), // cells align with imports.headers
    status: lit("pending", "valid", "invalid", "duplicate_in_file", "duplicate_existing", "opted_out", "imported", "updated", "skipped"),
    reason: v.optional(v.string()), parseError: v.optional(v.string()),
  }).index("by_import_status", ["importId", "status"]).index("by_import_row", ["importId", "rowIndex"])
    .index("by_import_phone", ["importId", "phone"])
    .index("by_import_phone_row", ["importId", "phone", "rowIndex"]),

  consentEvents: defineTable({
    businessId: v.id("businesses"), contactId: v.optional(v.id("contacts")), phone: v.string(),
    from: v.optional(consentStatus), to: consentStatus, channel: v.optional(channelType),
    source: v.string(), actorType: lit("user", "system", "customer", "import", "api"), actorUserId: v.optional(userId),
    at: v.number(),
  }).index("by_business_time", ["businessId", "at"]).index("by_contact", ["contactId", "at"]),

  suppressions: defineTable({
    businessId: v.id("businesses"), phone: v.string(), channel: lit("all", "whatsapp", "sms"),
    reason: lit("keyword", "link", "manual", "import", "complaint", "invalid"),
    sourceMessageId: v.optional(v.id("messages")), createdBy: v.optional(userId), createdAt: v.number(),
  }).index("by_business_phone", ["businessId", "phone"]).index("by_business_time", ["businessId", "createdAt"]),
};
