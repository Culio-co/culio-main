// Spec §7.6 automation graphs: triggers, blocks, branches and structural validation.
// Pure (no server imports) so the flow builder validates as you edit.

export type GraphNode = { id: string; type: string; position: { x: number; y: number }; config: Record<string, unknown> };
export type GraphEdge = { id: string; source: string; target: string; branch?: string };
export type Graph = { nodes: GraphNode[]; edges: GraphEdge[] };

export const TRIGGER_TYPES = [
  "inbound_message", "capture_link", "contact_created", "tag_added", "inactivity", "date_field",
  "conversation_closed", "conversion_recorded", "campaign_reply", "manual",
] as const;
export type TriggerType = (typeof TRIGGER_TYPES)[number];
/** Triggers fired by the hourly scan instead of an event. */
export const SCANNED_TRIGGERS: TriggerType[] = ["inactivity", "date_field"];

export const BLOCK_TYPES = [
  "trigger", "wait", "condition", "send_whatsapp", "send_sms", "ask_question", "tag_contact", "update_contact",
  "create_task", "notify_team", "mark_converted", "stop",
] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

/** `create_task` assignee for the workspace owner. Graphs saved before chat assignment was removed use `conversation_assignee`. */
export const OWNER_ASSIGNEE = "owner";
export const isOwnerAssignee = (value: unknown) => value === OWNER_ASSIGNEE || value === "conversation_assignee";

export const MAX_NODES = 60;
export const MAX_STEPS_PER_RUN = 200;
export const NODES_PER_INVOCATION = 25;

export const TRIGGER_LABELS: Record<TriggerType, string> = {
  inbound_message: "New message received", capture_link: "QR code or link used", contact_created: "Contact created",
  tag_added: "Tag added", inactivity: "Customer inactive", date_field: "Date reached (birthday, appointment…)",
  conversation_closed: "Conversation closed", conversion_recorded: "Conversion recorded", campaign_reply: "Campaign reply",
  manual: "Enrolled manually",
};

export const BLOCK_LABELS: Record<BlockType, string> = {
  trigger: "Trigger", wait: "Wait", condition: "Condition", send_whatsapp: "Send WhatsApp", send_sms: "Send SMS",
  ask_question: "Ask a question", tag_contact: "Tag contact", update_contact: "Update contact",
  create_task: "Create task", notify_team: "Notify team", mark_converted: "Mark converted", stop: "Stop",
};

/** Contact fields `update_contact` may set (custom fields as `custom.<key>`). */
export const UPDATABLE_FIELDS = ["firstName", "lastName", "email", "preferredService", "birthday", "lifecycleStage", "leadTemperature"] as const;

/** Operators for a `{ contextKey, op, value }` condition on a saved answer. */
export const CONDITION_OPS = ["equals", "contains", "is_set", "gte", "lte"];

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : NaN);

/** Branch names a node must connect (an `ask_question` with choices needs one branch per choice). */
export function requiredBranches(node: GraphNode): string[] {
  switch (node.type) {
    case "stop": return [];
    case "condition": return ["yes", "no"];
    case "ask_question": {
      const choices = Array.isArray(node.config.choices) ? (node.config.choices as unknown[]).map(str).filter(Boolean) : [];
      return node.config.expects === "choice" && choices.length ? [...choices, "timeout"] : ["reply", "timeout"];
    }
    default: return ["default"];
  }
}

/** The edge followed out of `nodeId` for `branch` ("default" also matches edges without a branch). */
export function nextNodeId(graph: Graph, nodeId: string, branch = "default"): string | null {
  const edges = graph.edges.filter(edge => edge.source === nodeId);
  const edge = edges.find(item => (item.branch ?? "default") === branch)
    ?? (branch !== "default" ? undefined : edges.find(item => !item.branch));
  return edge?.target ?? null;
}

export function triggerNode(graph: Graph): GraphNode | undefined {
  return graph.nodes.find(node => node.type === "trigger");
}

function configError(node: GraphNode): string | null {
  const c = node.config ?? {};
  switch (node.type) {
    case "trigger": {
      const type = str(c.type) as TriggerType;
      if (!TRIGGER_TYPES.includes(type)) return "Choose what starts this automation.";
      if (type === "tag_added" && !str(c.tagId)) return "Choose the tag that starts this automation.";
      if (type === "inactivity" && !(num(c.days) >= 1)) return "Enter how many days of inactivity start this automation.";
      if (type === "date_field" && !str(c.field)) return "Choose the date field (birthday or a custom date).";
      return null;
    }
    case "wait":
      if (str(c.untilTime)) return /^([01]\d|2[0-3]):[0-5]\d$/.test(str(c.untilTime)) ? null : "Enter a time like 09:00.";
      return num(c.amount) > 0 && ["minutes", "hours", "days"].includes(str(c.unit)) ? null : "Enter how long to wait.";
    case "condition":
      if (c.rules) return null;
      if (str(c.replyContains)) return null;
      return str(c.contextKey) && CONDITION_OPS.includes(str(c.op)) ? null : "Set up the condition.";
    case "send_whatsapp": return str(c.templateId) || str(c.body) ? null : "Choose a template or write a message.";
    case "send_sms": return str(c.body) ? null : "Write the SMS.";
    case "ask_question": {
      if (!str(c.body)) return "Write the question.";
      if (!["whatsapp", "sms"].includes(str(c.channel))) return "Choose the channel for the question.";
      if (!/^[A-Za-z_][A-Za-z0-9_]{0,40}$/.test(str(c.saveAs))) return "Name where the answer is saved (letters, numbers, underscores).";
      if (!(num(c.timeoutMinutes) > 0)) return "Enter how long to wait for an answer.";
      if (c.expects === "choice" && !(Array.isArray(c.choices) && (c.choices as unknown[]).map(str).filter(Boolean).length >= 2)) return "Add at least two choices.";
      return null;
    }
    case "tag_contact": {
      const add = Array.isArray(c.add) ? c.add : [];
      const remove = Array.isArray(c.remove) ? c.remove : [];
      return add.length + remove.length > 0 ? null : "Choose tags to add or remove.";
    }
    case "update_contact": {
      const field = str(c.field);
      const ok = (UPDATABLE_FIELDS as readonly string[]).includes(field) || /^custom\.[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(field);
      if (!ok) return "Choose the contact field to update.";
      return c.value !== undefined || str(c.fromContext) ? null : "Set the value or the saved answer to use.";
    }
    case "create_task":
      if (!str(c.title)) return "Give the task a title.";
      if (!(num(c.dueInMinutes) >= 0)) return "Enter when the task is due.";
      return str(c.assignee) ? null : "Choose who gets the task.";
    case "notify_team": {
      const to = (c.to ?? {}) as { userIds?: unknown[]; permission?: string };
      if (!str(c.message)) return "Write the notification.";
      return (Array.isArray(to.userIds) && to.userIds.length) || str(to.permission) ? null : "Choose who to notify.";
    }
    case "mark_converted": return ["booking", "quote", "sale", "visit", "other"].includes(str(c.type)) ? null : "Choose the conversion type.";
    case "stop": return null;
    default: return "Unknown block.";
  }
}

export type GraphIssue = { nodeId?: string; message: string };

/**
 * Structural validation (§7.6): one trigger, known blocks with complete config, every branch
 * connected, edges between existing nodes, and every cycle passing through a wait or a question.
 * Reference checks (templates approved, tags and members exist) run on the server.
 */
export function validateGraph(graph: Graph): GraphIssue[] {
  const issues: GraphIssue[] = [];
  const ids = new Set<string>();
  if (graph.nodes.length > MAX_NODES) issues.push({ message: `Use at most ${MAX_NODES} blocks.` });
  for (const node of graph.nodes) {
    if (ids.has(node.id)) issues.push({ nodeId: node.id, message: "Two blocks share an id." });
    ids.add(node.id);
    if (!(BLOCK_TYPES as readonly string[]).includes(node.type)) issues.push({ nodeId: node.id, message: "Unknown block." });
  }
  const triggers = graph.nodes.filter(node => node.type === "trigger");
  if (triggers.length !== 1) issues.push({ message: "An automation needs exactly one trigger." });
  for (const edge of graph.edges) {
    if (!ids.has(edge.source) || !ids.has(edge.target)) issues.push({ message: "A connection points to a missing block." });
    if (graph.edges.some(other => other !== edge && other.source === edge.source && (other.branch ?? "default") === (edge.branch ?? "default"))) {
      issues.push({ nodeId: edge.source, message: "A branch is connected twice." });
    }
  }
  if (graph.edges.some(edge => edge.target === triggers[0]?.id)) issues.push({ nodeId: triggers[0]?.id, message: "Nothing can lead back to the trigger." });
  for (const node of graph.nodes) {
    const error = configError(node);
    if (error) issues.push({ nodeId: node.id, message: error });
    for (const branch of requiredBranches(node)) {
      if (!nextNodeId(graph, node.id, branch)) issues.push({ nodeId: node.id, message: branch === "default" ? "Connect this block to the next step (or a Stop block)." : `Connect the “${branch}” branch.` });
    }
  }
  // Cycles must contain a wait or a question (otherwise a run would loop instantly).
  const pausing = new Set(graph.nodes.filter(node => node.type === "wait" || node.type === "ask_question").map(node => node.id));
  const adjacency = new Map<string, string[]>();
  for (const edge of graph.edges) if (!pausing.has(edge.source)) adjacency.set(edge.source, [...(adjacency.get(edge.source) ?? []), edge.target]);
  const state = new Map<string, 1 | 2>();
  const visit = (id: string): boolean => {
    if (pausing.has(id)) return false;
    if (state.get(id) === 1) return true;
    if (state.get(id) === 2) return false;
    state.set(id, 1);
    const cyclic = (adjacency.get(id) ?? []).some(visit);
    state.set(id, 2);
    return cyclic;
  };
  if (graph.nodes.some(node => visit(node.id))) issues.push({ message: "A loop needs a Wait or a question in it." });
  return issues;
}

/** Wait duration in ms for `{ amount, unit }` (untilTime is resolved by the runtime in the business time zone). */
export function waitMs(config: Record<string, unknown>): number {
  const amount = num(config.amount);
  const unit = { minutes: 60_000, hours: 3_600_000, days: 86_400_000 }[str(config.unit)] ?? 0;
  return Number.isFinite(amount) ? amount * unit : 0;
}

/** Choice matching for `ask_question`: by number ("2") or by text, case-insensitive. */
export function matchChoice(answer: string, choices: string[]): string | null {
  const text = answer.trim().toLowerCase();
  const index = Number(text);
  if (Number.isInteger(index) && index >= 1 && index <= choices.length) return choices[index - 1];
  return choices.find(choice => choice.trim().toLowerCase() === text)
    ?? choices.find(choice => text.includes(choice.trim().toLowerCase())) ?? null;
}

/** Small builder for system templates and tests: nodes laid out top to bottom. */
export function linearGraph(steps: Array<{ id: string; type: BlockType; config?: Record<string, unknown>; next?: Record<string, string> }>): Graph {
  const nodes = steps.map((step, index) => ({ id: step.id, type: step.type, position: { x: 240, y: 40 + index * 140 }, config: step.config ?? {} }));
  const edges: GraphEdge[] = [];
  steps.forEach((step, index) => {
    const routes = step.next ?? (step.type === "stop" || index === steps.length - 1 ? {} : { default: steps[index + 1].id });
    for (const [branch, target] of Object.entries(routes)) edges.push({ id: `${step.id}-${branch}`, source: step.id, target, ...(branch === "default" ? {} : { branch }) });
  });
  return { nodes, edges };
}

/** `{ contextKey, op, value }` against the run context (saved answers). */
export function compareContext(actual: unknown, op: string, expected: unknown): boolean {
  const text = actual === undefined || actual === null ? "" : String(actual).trim();
  if (op === "is_set") return text !== "";
  if (op === "equals") return text.toLowerCase() === String(expected ?? "").trim().toLowerCase();
  if (op === "contains") return text.toLowerCase().includes(String(expected ?? "").trim().toLowerCase());
  const match = text.match(/-?\d+(\.\d+)?/);
  if (!match) return false;
  const number = Number(match[0]);
  return op === "gte" ? number >= Number(expected) : op === "lte" ? number <= Number(expected) : false;
}
