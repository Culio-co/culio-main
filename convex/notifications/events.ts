import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { notify } from "./lib";

export async function notifyHotLead(ctx: MutationCtx, contact: Doc<"contacts">, conversation?: Doc<"conversations">) {
  if (contact.isSample) return;
  const name = [contact.firstName, contact.lastName].filter(Boolean).join(" ") || "Contact";
  await notify(ctx, {
    businessId: contact.businessId, to: { permission: conversation ? "inbox.manage" : "contacts.edit" },
    type: "hot_lead", title: "New hot lead", body: name,
    href: conversation ? `/dashboard/inbox/${conversation._id}` : `/dashboard/contacts/${contact._id}`,
  });
}
