// Plain-language labels for message states and failure reasons (shared by bubbles, campaign reports and the Inbox).

export type ChannelType = "whatsapp" | "sms"
export type MessageStatus = "queued" | "sending" | "sent" | "delivered" | "read" | "failed" | "received" | "note"
export type FailureReason =
  | "invalid_number" | "opted_out" | "no_consent" | "whatsapp_unavailable" | "template_not_approved" | "window_closed"
  | "insufficient_credits" | "channel_disconnected" | "plan_limit" | "contact_deleted" | "cancelled" | "provider_error"

export const CHANNEL_LABELS: Record<ChannelType, string> = { whatsapp: "WhatsApp", sms: "SMS" }

export const DELIVERY_LABELS: Record<MessageStatus, string> = {
    queued: "Queued", sending: "Sending", sent: "Sent", delivered: "Delivered", read: "Read",
    failed: "Failed", received: "Received", note: "Internal note",
}

export const FAILURE_REASON_LABELS: Record<FailureReason, string> = {
    invalid_number: "Invalid number",
    opted_out: "Contact opted out",
    no_consent: "No marketing consent",
    whatsapp_unavailable: "WhatsApp unavailable for this number",
    template_not_approved: "Template not approved",
    window_closed: "24-hour reply window closed",
    insufficient_credits: "Not enough SMS credits",
    channel_disconnected: "Channel disconnected",
    plan_limit: "Not included in your plan",
    contact_deleted: "Contact deleted",
    cancelled: "Cancelled",
    provider_error: "Provider error",
}

/** Reasons a person can fix and then retry (matches convex/messaging/mutations.ts RETRYABLE_REASONS). */
export const RETRYABLE_REASONS: readonly FailureReason[] = ["provider_error", "insufficient_credits", "template_not_approved", "channel_disconnected", "window_closed"]
