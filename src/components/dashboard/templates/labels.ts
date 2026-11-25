export const CATEGORY_LABELS: Record<string, string> = {
    promo: "Promo", winback: "Winback", appointment_reminder: "Appointment reminder", enquiry_follow_up: "Enquiry follow-up",
    review_request: "Review request", referral_request: "Referral request", event_invite: "Event invite", announcement: "Announcement",
    lead_qualification: "Lead qualification", quote_request: "Quote request", admissions: "Admissions", payment_reminder: "Payment reminder",
    post_service: "Post-service follow-up", birthday: "Birthday",
}

export const VARIABLE_LABELS: Record<string, string> = {
    first_name: "First name", last_name: "Last name", full_name: "Full name", business_name: "Business name", city: "City",
    preferred_service: "Preferred service", last_visit_date: "Last visit date", branch_name: "Branch", staff_name: "Assigned staff member",
    appointment_date: "Appointment date",
}

export const STATUS_LABELS: Record<string, string> = {
    draft: "Draft", submitted: "Pending approval", approved: "Approved", rejected: "Rejected", archived: "Archived",
}

export const CHANNEL_CHOICES = [
    { value: "whatsapp", label: "WhatsApp" }, { value: "sms", label: "SMS" }, { value: "both", label: "WhatsApp and SMS" },
] as const

export const INDUSTRIES = [
    "Beauty, grooming, and wellness", "Restaurant, cafe, or bar", "Home services", "Education or training", "Retail", "Fitness",
    "Healthcare-adjacent services", "Events and creative services", "Professional services", "HVAC", "Roofing", "Real Estate",
]

export const WHATSAPP_APPROVAL_NOTE = "Some outbound WhatsApp messages may require template approval before they can be sent."
