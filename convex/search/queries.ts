import { v } from "convex/values";
import { query } from "../_generated/server";
import { contactDisplayName } from "../core/contacts";
import { can, requireMember } from "../core/tenancy";
import { normalizePhone } from "../lib/phone";

const limit = 5;
const contactCandidateLimit = 25;

function namedResult<Id extends string>(row: { _id: Id; name: string }) {
  return { _id: row._id, label: row.name };
}

/** The command palette follows the same permissions as its destination routes (§7.0). */
export const global = query({
  args: { businessId: v.id("businesses"), q: v.string() },
  handler: async (ctx, { businessId, q }) => {
    const { member, business } = await requireMember(ctx, businessId);
    const input = q.trim().slice(0, 120);
    const term = input.match(/[\p{L}\p{N}]+/gu)?.slice(0, 16).join(" ");
    if (!term) {
      return { contacts: [], conversations: [], campaigns: [], templates: [], segments: [], automations: [] };
    }

    const phone = normalizePhone(input, business.country);
    const contactTerm = phone?.phone.slice(1) ?? (/^[+\d\s()./-]+$/.test(input) ? input.replace(/\D/g, "") : term);
    const contactsAllowed = can(member.role, "contacts.view");
    const inboxAllowed = can(member.role, "inbox.manage");
    const campaignsAllowed = can(member.role, "campaigns.manage");

    const [contacts, campaigns, templates, segments, automations] = await Promise.all([
      (contactsAllowed || inboxAllowed)
        ? ctx.db.query("contacts")
          .withSearchIndex("search", s => s.search("searchText", contactTerm || term).eq("businessId", businessId))
          .filter(f => f.eq(f.field("deletedAt"), undefined))
          .take(inboxAllowed ? contactCandidateLimit : limit)
        : [],
      campaignsAllowed
        ? ctx.db.query("campaigns")
          .withSearchIndex("search", s => s.search("name", term).eq("businessId", businessId))
          .take(limit)
        : [],
      can(member.role, "templates.manage")
        ? ctx.db.query("templates")
          .withSearchIndex("search", s => s.search("name", term).eq("businessId", businessId))
          .filter(f => f.neq(f.field("status"), "archived"))
          .take(limit)
        : [],
      campaignsAllowed
        ? ctx.db.query("segments")
          .withSearchIndex("search", s => s.search("name", term).eq("businessId", businessId))
          .filter(f => f.eq(f.field("archivedAt"), undefined))
          .take(limit)
        : [],
      can(member.role, "automations.manage")
        ? ctx.db.query("automations")
          .withSearchIndex("search", s => s.search("name", term).eq("businessId", businessId))
          .filter(f => f.neq(f.field("status"), "archived"))
          .take(limit)
        : [],
    ]);

    const conversations = inboxAllowed ? await Promise.all(contacts.map(async contact => {
      const row = await ctx.db.query("conversations")
        .withIndex("by_business_contact", i => i.eq("businessId", businessId).eq("contactId", contact._id))
        .first();
      return row ? {
        _id: row._id,
        label: contactDisplayName(contact),
        detail: row.lastChannel === "whatsapp" ? "WhatsApp" : "SMS",
      } : null;
    })) : [];

    return {
      contacts: contactsAllowed ? contacts.slice(0, limit).map(contact => ({
        _id: contact._id, label: contactDisplayName(contact), detail: contact.phone,
      })) : [],
      conversations: conversations.filter(row => row !== null).slice(0, limit),
      campaigns: campaigns.map(namedResult),
      templates: templates.map(namedResult),
      segments: segments.map(namedResult),
      automations: automations.map(namedResult),
    };
  },
});
