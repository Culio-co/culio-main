export type Goal = "promo" | "winback" | "appointment_reminder" | "enquiry_follow_up" | "review_request" | "referral_request" | "event_invite" | "announcement"
export type Strategy = "whatsapp_only" | "sms_only" | "whatsapp_then_sms" | "sms_then_whatsapp"

/** §7.5 step 1 goal cards. */
export const GOALS: Array<{ value: Goal; label: string; description: string; metric: string; service?: boolean }> = [
    { value: "promo", label: "Promo", description: "A limited-time offer or discount.", metric: "Replies and bookings" },
    { value: "winback", label: "Winback", description: "Bring back customers you haven't seen in a while.", metric: "Reactivated customers" },
    { value: "appointment_reminder", label: "Appointment reminder", description: "Reduce no-shows with a reminder.", metric: "Confirmations", service: true },
    { value: "enquiry_follow_up", label: "Enquiry follow-up", description: "Nudge leads who asked but didn't book.", metric: "Replies", service: true },
    { value: "review_request", label: "Review request", description: "Ask happy customers for a review.", metric: "Replies" },
    { value: "referral_request", label: "Referral request", description: "Ask loyal customers to tell a friend.", metric: "New leads" },
    { value: "event_invite", label: "Event invite", description: "Invite customers to a launch, tasting or open day.", metric: "RSVPs" },
    { value: "announcement", label: "New product or service", description: "Tell customers what's new.", metric: "Replies" },
]
export const GOAL_LABELS = Object.fromEntries(GOALS.map(goal => [goal.value, goal.label])) as Record<Goal, string>

export const STRATEGIES: Array<{ value: Strategy; label: string; channels: Array<"whatsapp" | "sms"> }> = [
    { value: "whatsapp_only", label: "WhatsApp only", channels: ["whatsapp"] },
    { value: "sms_only", label: "SMS only", channels: ["sms"] },
    { value: "whatsapp_then_sms", label: "WhatsApp first, SMS fallback", channels: ["whatsapp", "sms"] },
    { value: "sms_then_whatsapp", label: "SMS first, WhatsApp follow-up", channels: ["sms", "whatsapp"] },
]
export const STRATEGY_LABELS = Object.fromEntries(STRATEGIES.map(item => [item.value, item.label])) as Record<Strategy, string>

export const DEFAULT_OPT_OUT = "Reply STOP to opt out."
