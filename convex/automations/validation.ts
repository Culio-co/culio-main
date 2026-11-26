import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx, MutationCtx } from "../_generated/server";
import { findSendChannel } from "../channels/lib";
import { findActiveMember } from "../core/tenancy";
import { validateGraph, type Graph, type GraphIssue } from "./graph";
import { automationPurpose } from "./lib";

type Ctx = QueryCtx | MutationCtx;

/**
 * §7.6 validation: structural issues plus references (approved WhatsApp templates, existing tags,
 * active members). Warnings don't block activation: missing channel, pending template, consent.
 */
export async function validateAutomation(ctx: Ctx, automation: Doc<"automations">, graph: Graph): Promise<{ errors: GraphIssue[]; warnings: GraphIssue[] }> {
  const errors = validateGraph(graph);
  const warnings: GraphIssue[] = [];
  const businessId = automation.businessId;
  const channelsNeeded = new Set<"whatsapp" | "sms">();
  for (const node of graph.nodes) {
    const c = node.config ?? {};
    if (node.type === "send_whatsapp") channelsNeeded.add("whatsapp");
    if (node.type === "send_sms") channelsNeeded.add("sms");
    if (node.type === "ask_question") channelsNeeded.add(c.channel === "sms" ? "sms" : "whatsapp");
    if (node.type === "send_whatsapp" && typeof c.templateId === "string" && c.templateId) {
      const id = ctx.db.normalizeId("templates", c.templateId);
      const template = id ? await ctx.db.get(id) : null;
      if (!template || template.businessId !== businessId || template.status === "archived") errors.push({ nodeId: node.id, message: "The chosen template no longer exists." });
      else if (template.status === "submitted") warnings.push({ nodeId: node.id, message: `Template “${template.name}” is pending approval.` });
      else if (template.status !== "approved") errors.push({ nodeId: node.id, message: `Template “${template.name}” must be approved.` });
    }
    if (node.type === "ask_question" && c.channel !== "sms" && Number(c.timeoutMinutes) >= 24 * 60
      && graph.edges.some(edge => edge.source === node.id && edge.branch === "timeout")) {
      warnings.push({ nodeId: node.id, message: "The WhatsApp reply window closes after 24 hours. Wait less than 24 hours, or send an approved template after the timeout." });
    }
    if (node.type === "send_whatsapp" && !c.templateId) {
      warnings.push({ nodeId: node.id, message: "Free-text WhatsApp only reaches people who wrote to you in the last 24 hours. Choose an approved template to reach everyone." });
    }
    const tagIds = node.type === "tag_contact" ? [...((c.add ?? []) as string[]), ...((c.remove ?? []) as string[])]
      : node.type === "trigger" && c.type === "tag_added" && typeof c.tagId === "string" ? [c.tagId] : [];
    for (const tagId of tagIds) {
      const id = ctx.db.normalizeId("tags", tagId);
      const tag = id ? await ctx.db.get(id) : null;
      if (!tag || tag.businessId !== businessId) errors.push({ nodeId: node.id, message: "A chosen tag no longer exists." });
    }
    const userIds = node.type === "assign_conversation" && c.userId !== "auto" ? [String(c.userId ?? "")]
      : node.type === "create_task" && c.assignee !== "conversation_assignee" ? [String(c.assignee ?? "")]
        : node.type === "notify_team" ? (((c.to as { userIds?: string[] } | undefined)?.userIds) ?? []) : [];
    for (const userId of userIds) {
      if (userId && !(await findActiveMember(ctx, businessId, userId))) errors.push({ nodeId: node.id, message: "A chosen team member is no longer active." });
    }
  }
  for (const channel of channelsNeeded) {
    if (!(await findSendChannel(ctx, businessId, channel))) warnings.push({ message: `Connect ${channel === "sms" ? "SMS" : "WhatsApp"}: this automation sends on it.` });
  }
  if (automationPurpose(automation) === "marketing") warnings.push({ message: "Only contacts who allow marketing messages will enter this automation." });
  return { errors, warnings };
}

export async function requireAutomation(ctx: Ctx, businessId: Id<"businesses">, automationId: Id<"automations">) {
  const automation = await ctx.db.get(automationId);
  return automation && automation.businessId === businessId ? automation : null;
}
