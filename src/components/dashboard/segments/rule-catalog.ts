import { CUSTOM_OPERATORS, FIELD_OPERATORS } from "../../../../convex/segments/rules"

// Labels and value inputs for the §7.4 rule table (operators come from convex/segments/rules).

export type ValueKind = "none" | "days" | "date" | "tag" | "enum" | "member" | "branch" | "campaign" | "campaignText" | "text" | "number"

export const FIELD_LABELS: Record<string, string> = {
    lastVisitAt: "Last visit", lastInteractionAt: "Last interaction", lastInboundAt: "Last message from them", lastCampaignAt: "Last campaign received",
    createdAt: "Date added", tag: "Tag", source: "Lead source", lifecycleStage: "Lifecycle stage", leadTemperature: "Lead temperature",
    consent: "Consent", channel: "Channel", preferredService: "Preferred service", birthday: "Birthday", campaignReply: "Campaign reply",
    conversion: "Conversion", owner: "Owner", branch: "Branch",
}

export const OP_LABELS: Record<string, string> = {
    more_than_days_ago: "more than … days ago", less_than_days_ago: "in the last … days", before: "before", after: "after", is_set: "is set", is_not_set: "is not set",
    has: "has", has_not: "does not have", is: "is", is_not: "is not", allows_marketing: "allows marketing", has_whatsapp: "has WhatsApp",
    sms_only: "only has SMS", has_sms: "can receive SMS", contains: "contains", this_month: "is this month", in_next_days: "is in the next … days",
    replied: "replied to", not_replied: "did not reply to", reply_contains: "replied with words", has_converted: "has converted",
    not_converted: "has not converted", converted_in_last_days: "converted in the last … days", gt: "is more than", gte: "is at least",
    lt: "is less than", lte: "is at most", is_true: "is yes", is_false: "is no",
}

export const ENUM_OPTIONS: Record<string, Array<{ value: string; label: string }>> = {
    source: ["manual", "import", "qr", "whatsapp_link", "website", "instagram", "google_business", "ads", "referral", "api", "inbound", "sample"]
        .map(value => ({ value, label: { qr: "QR code", whatsapp_link: "WhatsApp link", google_business: "Google Business", api: "API", ads: "Ads", inbound: "Inbound message" }[value] ?? value.charAt(0).toUpperCase() + value.slice(1) })),
    lifecycleStage: [["new_lead", "New lead"], ["lead", "Lead"], ["customer", "Customer"], ["vip", "VIP"], ["at_risk", "At risk"], ["inactive", "Inactive"]].map(([value, label]) => ({ value, label })),
    leadTemperature: [["hot", "Hot"], ["warm", "Warm"], ["cold", "Cold"]].map(([value, label]) => ({ value, label })),
    consent: [["granted", "Granted"], ["service_only", "Service only"], ["unknown", "Unknown"], ["do_not_message", "Do not message"]].map(([value, label]) => ({ value, label })),
}

export type CustomField = { key: string; label: string; type: "text" | "number" | "date" | "select" | "boolean"; options?: string[] }

const CUSTOM_OPS: Record<CustomField["type"], string[]> = {
    text: ["is", "is_not", "contains", "is_set", "is_not_set"], number: ["is", "gt", "gte", "lt", "lte", "is_set", "is_not_set"],
    date: ["before", "after", "more_than_days_ago", "less_than_days_ago", "is_set", "is_not_set"], select: ["is", "is_not", "is_set", "is_not_set"],
    boolean: ["is_true", "is_false", "is_set"],
}

export function operatorsFor(field: string, customFields: CustomField[]): string[] {
    if (field.startsWith("custom.")) {
        const custom = customFields.find(item => `custom.${item.key}` === field)
        return (custom ? CUSTOM_OPS[custom.type] : CUSTOM_OPERATORS).filter(op => CUSTOM_OPERATORS.includes(op))
    }
    return [...(FIELD_OPERATORS[field] ?? [])]
}

export function valueKind(field: string, op: string, customFields: CustomField[]): ValueKind {
    if (["is_set", "is_not_set", "allows_marketing", "has_whatsapp", "sms_only", "has_sms", "this_month", "has_converted", "not_converted", "is_true", "is_false"].includes(op)) return "none"
    if (["more_than_days_ago", "less_than_days_ago", "in_next_days", "converted_in_last_days"].includes(op)) return "days"
    if (op === "before" || op === "after") return "date"
    if (field === "tag") return "tag"
    if (field === "owner") return "member"
    if (field === "branch") return "branch"
    if (field === "campaignReply") return op === "reply_contains" ? "campaignText" : "campaign"
    if (field in ENUM_OPTIONS) return "enum"
    if (field.startsWith("custom.")) {
        const custom = customFields.find(item => `custom.${item.key}` === field)
        if (custom?.type === "number" || ["gt", "gte", "lt", "lte"].includes(op)) return "number"
    }
    return "text"
}

/** A sensible starting value when the field or operator changes. */
export function defaultValue(kind: ValueKind): unknown {
    if (kind === "days") return 30
    if (kind === "date") return new Date().toISOString().slice(0, 10)
    if (kind === "campaignText") return { campaignId: "", text: "" }
    if (kind === "number") return 0
    return kind === "none" ? undefined : ""
}
