import type { Doc } from "../_generated/dataModel";
import { CUSTOM_FIELD_KEY } from "../core/contacts";
import { addDays, DAY, dayKey, isDayKey, startOfDay } from "../lib/time";

// Spec §7.4 rule model, evaluated without database access. Facts that need indexed lookups
// (campaign replies, conversions) are loaded by segments/lib.ts and passed in `facts`.

export type Rule = { field: string; op: string; value?: unknown };
export type Rules = Doc<"segments">["rules"];
export type Contact = Doc<"contacts">;

export type EvalContext = { now: number; timeZone: string; marketingRequiresExplicitConsent: boolean };
/** Per-contact lookups: reply texts per campaign (null = no reply / not a recipient) and conversion times. */
export type Facts = { campaignReplies: Record<string, string[] | null>; conversionTimes: number[] };
export const NO_FACTS: Facts = { campaignReplies: {}, conversionTimes: [] };

export const DATE_FIELDS = ["lastVisitAt", "lastInteractionAt", "lastInboundAt", "lastCampaignAt", "createdAt"] as const;
const DATE_OPS = ["more_than_days_ago", "less_than_days_ago", "before", "after", "is_set", "is_not_set"];
const ENUMS: Record<string, readonly string[]> = {
  source: ["manual", "import", "qr", "whatsapp_link", "website", "instagram", "google_business", "ads", "referral", "api", "inbound", "sample"],
  lifecycleStage: ["new_lead", "lead", "customer", "vip", "at_risk", "inactive"],
  leadTemperature: ["hot", "warm", "cold"],
  consent: ["granted", "service_only", "unknown", "do_not_message"],
};

/** Field → allowed operators (the §7.4 table). `custom.<key>` fields are handled separately. */
export const FIELD_OPERATORS: Record<string, readonly string[]> = {
  ...Object.fromEntries(DATE_FIELDS.map(field => [field, DATE_OPS])),
  tag: ["has", "has_not"],
  source: ["is", "is_not"], lifecycleStage: ["is", "is_not"], leadTemperature: ["is", "is_not"],
  consent: ["allows_marketing", "is"],
  channel: ["has_whatsapp", "sms_only", "has_sms"],
  preferredService: ["is", "contains", "is_set"],
  birthday: ["this_month", "in_next_days"],
  campaignReply: ["replied", "not_replied", "reply_contains"],
  conversion: ["has_converted", "not_converted", "converted_in_last_days"],
  owner: ["is", "is_not"], branch: ["is", "is_not"],
};
export const CUSTOM_OPERATORS = ["is", "is_not", "contains", "is_set", "is_not_set", "gt", "gte", "lt", "lte", "before", "after", "is_true", "is_false"];
export const MAX_RULES_PER_GROUP = 20;

const isNonEmptyString = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const isDays = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 3650;
const isDateValue = (value: unknown) => (typeof value === "number" && Number.isFinite(value)) || (typeof value === "string" && isDayKey(value));
const enumValues = (value: unknown): string[] | null =>
  typeof value === "string" ? [value] : Array.isArray(value) && value.length > 0 && value.every(item => typeof item === "string") ? value : null;

export function isCustomField(field: string) {
  return field.startsWith("custom.") && CUSTOM_FIELD_KEY.test(field.slice("custom.".length));
}

/** Problems with one rule, in plain language (empty when valid). */
export function ruleError(rule: Rule): string | null {
  const ops = isCustomField(rule.field) ? CUSTOM_OPERATORS : FIELD_OPERATORS[rule.field];
  if (!ops) return `"${rule.field}" is not a field you can filter on.`;
  if (!ops.includes(rule.op)) return `"${rule.op}" can't be used with ${rule.field}.`;
  const { field, op, value } = rule;
  const noValue = ["is_set", "is_not_set", "allows_marketing", "has_whatsapp", "sms_only", "has_sms", "this_month", "has_converted", "not_converted", "is_true", "is_false"];
  if (noValue.includes(op)) return null;
  if (op === "more_than_days_ago" || op === "less_than_days_ago" || op === "in_next_days" || op === "converted_in_last_days") {
    return isDays(value) ? null : "Enter a whole number of days.";
  }
  if (op === "before" || op === "after") return isDateValue(value) ? null : "Choose a date.";
  if (op === "replied" || op === "not_replied") return isNonEmptyString(value) ? null : "Choose a campaign.";
  if (op === "reply_contains") {
    const v = value as { campaignId?: unknown; text?: unknown } | undefined;
    return v && isNonEmptyString(v.campaignId) && isNonEmptyString(v.text) ? null : "Choose a campaign and the words to look for.";
  }
  if (field in ENUMS) {
    const values = enumValues(value);
    return values && values.every(item => ENUMS[field].includes(item)) ? null : "Choose a valid option.";
  }
  if (op === "gt" || op === "gte" || op === "lt" || op === "lte") return typeof value === "number" && Number.isFinite(value) ? null : "Enter a number.";
  if (isCustomField(field) && (op === "is" || op === "is_not")) {
    return ["string", "number", "boolean"].includes(typeof value) ? null : "Enter a value.";
  }
  return isNonEmptyString(value) ? null : "Enter a value.";
}

/** All problems with a rule set (empty when valid). */
export function validateRules(rules: Rules): string[] {
  const errors: string[] = [];
  if (rules.match !== "all" && rules.match !== "any") errors.push("Choose whether contacts must match all or any rules.");
  if (rules.include.length > MAX_RULES_PER_GROUP || rules.exclude.length > MAX_RULES_PER_GROUP) errors.push(`Use at most ${MAX_RULES_PER_GROUP} rules per group.`);
  for (const rule of [...rules.include, ...rules.exclude]) {
    const error = ruleError(rule);
    if (error) errors.push(error);
  }
  return errors;
}

export const ruleCount = (rules: Rules) => rules.include.length + rules.exclude.length;

/** Rules that need indexed lookups (segments/lib loads their facts). */
export function needsFacts(rules: Rules): { campaignIds: string[]; conversions: boolean } {
  const all = [...rules.include, ...rules.exclude];
  const campaignIds = new Set<string>();
  for (const rule of all) {
    if (rule.field !== "campaignReply") continue;
    const id = rule.op === "reply_contains" ? (rule.value as { campaignId: string }).campaignId : rule.value;
    if (typeof id === "string") campaignIds.add(id);
  }
  return { campaignIds: [...campaignIds], conversions: all.some(rule => rule.field === "conversion") };
}

function dateBound(value: unknown, timeZone: string, edge: "start" | "end") {
  if (typeof value === "number") return value;
  const day = value as string;
  return edge === "start" ? startOfDay(day, timeZone) : startOfDay(addDays(day, 1), timeZone);
}

function compareDate(at: number | undefined, op: string, value: unknown, ctx: EvalContext): boolean {
  if (op === "is_set") return at !== undefined;
  if (op === "is_not_set") return at === undefined;
  if (at === undefined) return false;
  if (op === "more_than_days_ago") return at < ctx.now - (value as number) * DAY;
  if (op === "less_than_days_ago") return at >= ctx.now - (value as number) * DAY;
  if (op === "before") return at < dateBound(value, ctx.timeZone, "start");
  if (op === "after") return at >= dateBound(value, ctx.timeZone, "end");
  return false;
}

function birthdayMatches(birthday: string | undefined, op: string, value: unknown, ctx: EvalContext): boolean {
  if (!birthday || !/^\d{2}-\d{2}$/.test(birthday)) return false;
  const today = dayKey(ctx.now, ctx.timeZone);
  if (op === "this_month") return birthday.slice(0, 2) === today.slice(5, 7);
  const days = Math.min(value as number, 366);
  for (let index = 0; index <= days; index++) {
    const day = addDays(today, index);
    const leap = isDayKey(`${day.slice(0, 4)}-02-29`);
    const target = birthday === "02-29" && !leap ? "02-28" : birthday;
    if (day.slice(5) === target) return true;
  }
  return false;
}

function customValue(contact: Contact, field: string) {
  return contact.customFields[field.slice("custom.".length)];
}

function compareCustom(raw: Contact["customFields"][string] | undefined, op: string, value: unknown, ctx: EvalContext): boolean {
  const set = raw !== undefined && raw !== null && raw !== "";
  if (op === "is_set") return set;
  if (op === "is_not_set") return !set;
  if (!set) return op === "is_not";
  switch (op) {
    case "is": return typeof raw === "string" && typeof value === "string" ? raw.toLowerCase() === value.toLowerCase() : raw === value;
    case "is_not": return !compareCustom(raw, "is", value, ctx);
    case "contains": return typeof raw === "string" && raw.toLowerCase().includes(String(value).toLowerCase());
    case "gt": return typeof raw === "number" && raw > (value as number);
    case "gte": return typeof raw === "number" && raw >= (value as number);
    case "lt": return typeof raw === "number" && raw < (value as number);
    case "lte": return typeof raw === "number" && raw <= (value as number);
    case "is_true": return raw === true;
    case "is_false": return raw === false;
    case "before":
    case "after": {
      const at = typeof raw === "number" ? raw : typeof raw === "string" && isDayKey(raw) ? startOfDay(raw, ctx.timeZone) : undefined;
      return compareDate(at, op, value, ctx);
    }
    default: return false;
  }
}

/** Evaluates one rule. Unknown fields or operators never match. */
export function evaluateRule(contact: Contact, rule: Rule, ctx: EvalContext, facts: Facts = NO_FACTS): boolean {
  const { field, op, value } = rule;
  if ((DATE_FIELDS as readonly string[]).includes(field)) return compareDate(contact[field as (typeof DATE_FIELDS)[number]], op, value, ctx);
  if (isCustomField(field)) return compareCustom(customValue(contact, field), op, value, ctx);
  switch (field) {
    case "tag": return op === "has" ? contact.tagIds.includes(value as never) : !contact.tagIds.includes(value as never);
    case "source":
    case "lifecycleStage":
    case "leadTemperature": {
      const current = contact[field];
      const hit = current !== undefined && (enumValues(value) ?? []).includes(current);
      return op === "is" ? hit : !hit;
    }
    case "consent":
      if (op === "is") return (enumValues(value) ?? []).includes(contact.consent.status);
      return contact.consent.status === "granted" || (contact.consent.status === "service_only" && !ctx.marketingRequiresExplicitConsent);
    case "channel":
      if (op === "has_whatsapp") return contact.whatsapp === "yes";
      if (op === "sms_only") return contact.whatsapp === "no" && contact.sms !== "no";
      return contact.sms !== "no";
    case "preferredService": {
      const service = contact.preferredService?.trim().toLowerCase();
      if (op === "is_set") return !!service;
      if (!service) return false;
      return op === "is" ? service === String(value).trim().toLowerCase() : service.includes(String(value).trim().toLowerCase());
    }
    case "birthday": return birthdayMatches(contact.birthday, op, value, ctx);
    case "campaignReply": {
      if (op === "reply_contains") {
        const { campaignId, text } = value as { campaignId: string; text: string };
        return (facts.campaignReplies[campaignId] ?? []).some(reply => reply.toLowerCase().includes(text.toLowerCase()));
      }
      const replied = facts.campaignReplies[value as string] != null;
      return op === "replied" ? replied : !replied;
    }
    case "conversion":
      if (op === "has_converted") return facts.conversionTimes.length > 0;
      if (op === "not_converted") return facts.conversionTimes.length === 0;
      return facts.conversionTimes.some(at => at >= ctx.now - (value as number) * DAY);
    case "owner": return op === "is" ? contact.ownerUserId === value : contact.ownerUserId !== value;
    case "branch": return op === "is" ? contact.branchId === value : contact.branchId !== value;
    default: return false;
  }
}

/** Membership: deleted contacts never match; the include group by `match` (empty include = everyone); no exclude rule may match. */
export function matchesRules(contact: Contact, rules: Rules, ctx: EvalContext, facts: Facts = NO_FACTS): boolean {
  if (contact.deletedAt !== undefined) return false;
  const include = rules.include.length === 0 || (rules.match === "all"
    ? rules.include.every(rule => evaluateRule(contact, rule, ctx, facts))
    : rules.include.some(rule => evaluateRule(contact, rule, ctx, facts)));
  return include && !rules.exclude.some(rule => evaluateRule(contact, rule, ctx, facts));
}

export type RuleLabels = { tags?: Record<string, string>; campaigns?: Record<string, string>; members?: Record<string, string>; branches?: Record<string, string> };

const FIELD_LABELS: Record<string, string> = {
  lastVisitAt: "last visit", lastInteractionAt: "last interaction", lastInboundAt: "last message from them",
  lastCampaignAt: "last campaign received", createdAt: "date added", source: "lead source", lifecycleStage: "lifecycle stage",
  leadTemperature: "lead temperature", preferredService: "preferred service", owner: "owner", branch: "branch",
};
const words = (value: unknown) => (enumValues(value) ?? [String(value)]).map(item => item.replace(/_/g, " ")).join(" or ");

/** Human-readable clause for one rule, e.g. "last visit was more than 60 days ago". */
export function describeRule(rule: Rule, labels: RuleLabels = {}): string {
  const { field, op, value } = rule;
  const label = FIELD_LABELS[field] ?? (isCustomField(field) ? field.slice("custom.".length).replace(/_/g, " ") : field);
  const date = (v: unknown) => (typeof v === "number" ? new Date(v).toISOString().slice(0, 10) : String(v));
  switch (op) {
    case "more_than_days_ago": return `${label} was more than ${value} days ago`;
    case "less_than_days_ago": return `${label} was in the last ${value} days`;
    case "before": return `${label} is before ${date(value)}`;
    case "after": return `${label} is after ${date(value)}`;
    case "is_set": return `${label} is set`;
    case "is_not_set": return `${label} is not set`;
    case "has": return `tagged "${labels.tags?.[value as string] ?? "a tag"}"`;
    case "has_not": return `not tagged "${labels.tags?.[value as string] ?? "a tag"}"`;
    case "allows_marketing": return "consent allows marketing";
    case "has_whatsapp": return "has WhatsApp";
    case "sms_only": return "only has SMS";
    case "has_sms": return "can receive SMS";
    case "contains": return `${label} contains "${value}"`;
    case "this_month": return "birthday is this month";
    case "in_next_days": return `birthday is in the next ${value} days`;
    case "replied": return `replied to ${labels.campaigns?.[value as string] ?? "a campaign"}`;
    case "not_replied": return `didn't reply to ${labels.campaigns?.[value as string] ?? "a campaign"}`;
    case "reply_contains": {
      const { campaignId, text } = value as { campaignId: string; text: string };
      return `replied to ${labels.campaigns?.[campaignId] ?? "a campaign"} with "${text}"`;
    }
    case "has_converted": return "has converted";
    case "not_converted": return "hasn't converted";
    case "converted_in_last_days": return `converted in the last ${value} days`;
    case "gt": return `${label} is more than ${value}`;
    case "gte": return `${label} is at least ${value}`;
    case "lt": return `${label} is less than ${value}`;
    case "lte": return `${label} is at most ${value}`;
    case "is_true": return `${label} is yes`;
    case "is_false": return `${label} is no`;
    case "is":
    case "is_not": {
      const shown = field === "owner" ? labels.members?.[value as string] ?? "a team member"
        : field === "branch" ? labels.branches?.[value as string] ?? "a branch" : words(value);
      return `${field === "consent" ? "consent" : label} is ${op === "is_not" ? "not " : ""}${shown}`;
    }
    default: return `${label} ${op.replace(/_/g, " ")}`;
  }
}

/** One sentence for the whole segment, e.g. "Contacts whose last visit was more than 60 days ago and tagged "VIP", excluding …". */
export function describeRules(rules: Rules, labels: RuleLabels = {}): string {
  const joiner = rules.match === "all" ? " and " : " or ";
  const include = rules.include.length === 0 ? "All contacts" : `Contacts where ${rules.include.map(rule => describeRule(rule, labels)).join(joiner)}`;
  const exclude = rules.exclude.length === 0 ? "" : `, excluding those where ${rules.exclude.map(rule => describeRule(rule, labels)).join(" or ")}`;
  return `${include}${exclude}.`;
}

