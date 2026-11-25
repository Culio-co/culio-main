// Spec §7.7 system catalog ("Culio library"). Cloned into a business with useSystem or
// seedDemo; clones are independent of this file. Copy uses only TEMPLATE_VARIABLES.

export type SystemTemplate = {
  systemKey: string; name: string; category: string; industry?: string; bestFor: string;
  channel: "whatsapp" | "sms" | "both"; body: string; smsBody?: string; footer?: string;
  waCategory?: "marketing" | "utility";
  buttons?: Array<{ type: "quick_reply" | "url" | "call"; text: string; value?: string }>;
  setupMinutes: number; recommendedChannel: "whatsapp" | "sms";
};

const STOP = "Reply STOP to opt out.";

export const SYSTEM_TEMPLATES: SystemTemplate[] = [
  {
    systemKey: "beauty_winback", name: "Beauty winback", category: "winback", industry: "Beauty, grooming, and wellness",
    bestFor: "Clients who haven't booked in 60 days", channel: "both", waCategory: "marketing", setupMinutes: 3, recommendedChannel: "whatsapp",
    body: "Hi {{first_name}}, we miss you at {{business_name}}! It's been a while since your last visit. Book this week and enjoy 15% off your next appointment.",
    smsBody: "Hi {{first_name}}, we miss you at {{business_name}}! Book this week for 15% off.", footer: STOP,
    buttons: [{ type: "quick_reply", text: "Book now" }, { type: "quick_reply", text: "Not now" }],
  },
  {
    systemKey: "restaurant_promo", name: "Restaurant promo", category: "promo", industry: "Restaurant, cafe, or bar",
    bestFor: "Filling quiet weekday tables", channel: "both", waCategory: "marketing", setupMinutes: 2, recommendedChannel: "whatsapp",
    body: "Hi {{first_name}}! This week at {{business_name}}: buy one main, get a second at half price, Monday to Thursday. Reply to reserve your table.",
    smsBody: "{{business_name}}: buy one main, get the second half price Mon-Thu. Reply to book.", footer: STOP,
  },
  {
    systemKey: "rainy_day_promo", name: "Rainy day promo", category: "promo", bestFor: "Same-day offers when the weather keeps people in",
    channel: "both", waCategory: "marketing", setupMinutes: 2, recommendedChannel: "whatsapp",
    body: "Rainy day in {{city}}? Stay dry and treat yourself, {{first_name}}. Show this message at {{business_name}} today for 20% off.",
    smsBody: "Rainy day in {{city}}? Show this SMS at {{business_name}} today for 20% off.", footer: STOP,
  },
  {
    systemKey: "real_estate_lead_qualification", name: "Real estate lead qualification", category: "lead_qualification", industry: "Real Estate",
    bestFor: "New property enquiries", channel: "whatsapp", waCategory: "utility", setupMinutes: 3, recommendedChannel: "whatsapp",
    body: "Thanks for your interest, {{first_name}}! To find the right property for you, are you looking to rent or buy, and in which area?",
    buttons: [{ type: "quick_reply", text: "Rent" }, { type: "quick_reply", text: "Buy" }],
  },
  {
    systemKey: "open_house_follow_up", name: "Open house follow-up", category: "enquiry_follow_up", industry: "Real Estate",
    bestFor: "Visitors after a viewing or open house", channel: "both", waCategory: "utility", setupMinutes: 2, recommendedChannel: "whatsapp",
    body: "Hi {{first_name}}, thanks for visiting with {{business_name}}. Would you like to book a second viewing or get the full price breakdown?",
    smsBody: "Hi {{first_name}}, thanks for visiting. Reply to book a second viewing with {{business_name}}.",
  },
  {
    systemKey: "home_service_quote_request", name: "Home service quote request", category: "quote_request", industry: "Home services",
    bestFor: "Turning enquiries into quotes", channel: "whatsapp", waCategory: "utility", setupMinutes: 3, recommendedChannel: "whatsapp",
    body: "Hi {{first_name}}, thanks for contacting {{business_name}}. Send us a photo of the job and your address, and we'll reply with a quote today.",
  },
  {
    systemKey: "ac_servicing_reminder", name: "AC servicing reminder", category: "appointment_reminder", industry: "HVAC",
    bestFor: "Customers due for a service", channel: "both", waCategory: "utility", setupMinutes: 2, recommendedChannel: "sms",
    body: "Hi {{first_name}}, your AC is due for its regular service. Reply with a convenient day and {{business_name}} will confirm a time.",
    smsBody: "Hi {{first_name}}, your AC is due for a service. Reply with a good day and {{business_name}} will confirm.",
  },
  {
    systemKey: "education_admissions_follow_up", name: "Education admissions follow-up", category: "admissions", industry: "Education or training",
    bestFor: "Parents and students who enquired", channel: "whatsapp", waCategory: "utility", setupMinutes: 3, recommendedChannel: "whatsapp",
    body: "Hi {{first_name}}, thanks for your interest in {{business_name}}. Admissions are open. Would you like the fees and the application checklist?",
    buttons: [{ type: "quick_reply", text: "Send details" }, { type: "quick_reply", text: "Call me" }],
  },
  {
    systemKey: "course_admissions_follow_up", name: "Course admissions follow-up", category: "admissions", industry: "Education or training",
    bestFor: "Course enquiries that haven't applied", channel: "sms", setupMinutes: 2, recommendedChannel: "sms",
    body: "Hi {{first_name}}, places on our next course at {{business_name}} are filling up. Reply YES and we'll help you apply.",
  },
  {
    systemKey: "review_request_whatsapp", name: "Review request", category: "review_request", bestFor: "Happy customers after a visit",
    channel: "whatsapp", waCategory: "marketing", setupMinutes: 2, recommendedChannel: "whatsapp",
    body: "Thanks for choosing {{business_name}}, {{first_name}}! How would you rate your visit from 1 to 5? Your feedback helps us improve.",
    buttons: [{ type: "quick_reply", text: "5 - Great" }, { type: "quick_reply", text: "3 - Okay" }, { type: "quick_reply", text: "1 - Poor" }],
  },
  {
    systemKey: "review_request_sms", name: "Review request (SMS)", category: "review_request", bestFor: "Customers without WhatsApp",
    channel: "sms", setupMinutes: 2, recommendedChannel: "sms",
    body: "Thanks for visiting {{business_name}}, {{first_name}}! How was it? Reply with a score from 1 to 5. Reply STOP to opt out.",
  },
  {
    systemKey: "referral_request", name: "Referral request", category: "referral_request", bestFor: "Loyal customers a week after a purchase",
    channel: "both", waCategory: "marketing", setupMinutes: 2, recommendedChannel: "whatsapp",
    body: "Hi {{first_name}}, know someone who'd love {{business_name}}? Share this number with a friend. When they book, you both get 10% off.",
    smsBody: "Hi {{first_name}}, refer a friend to {{business_name}} and you both get 10% off.", footer: STOP,
  },
  {
    systemKey: "appointment_reminder_whatsapp", name: "Appointment reminder", category: "appointment_reminder", bestFor: "The day before a booking",
    channel: "whatsapp", waCategory: "utility", setupMinutes: 2, recommendedChannel: "whatsapp",
    body: "Hi {{first_name}}, this is a reminder of your appointment at {{business_name}} on {{appointment_date}}. Reply YES to confirm or NO to reschedule.",
    buttons: [{ type: "quick_reply", text: "Yes" }, { type: "quick_reply", text: "No" }],
  },
  {
    systemKey: "appointment_reminder_sms", name: "Appointment reminder (SMS)", category: "appointment_reminder", bestFor: "Reminders that must arrive without data",
    channel: "sms", setupMinutes: 2, recommendedChannel: "sms",
    body: "Reminder: your appointment at {{business_name}} is on {{appointment_date}}. Reply YES to confirm or NO to reschedule.",
  },
  {
    systemKey: "new_enquiry_follow_up", name: "New enquiry follow-up", category: "enquiry_follow_up", bestFor: "Leads that went quiet after asking",
    channel: "both", waCategory: "utility", setupMinutes: 2, recommendedChannel: "whatsapp",
    body: "Hi {{first_name}}, just checking in from {{business_name}}. Do you still need help with your enquiry? We're happy to answer any questions.",
    smsBody: "Hi {{first_name}}, {{business_name}} here. Still need help with your enquiry? Just reply.",
  },
  {
    systemKey: "birthday_offer", name: "Birthday offer", category: "birthday", bestFor: "Customers with a birthday this month",
    channel: "both", waCategory: "marketing", setupMinutes: 2, recommendedChannel: "whatsapp",
    body: "Happy birthday, {{first_name}}! To celebrate, {{business_name}} has a gift for you: 20% off any visit this month.",
    smsBody: "Happy birthday {{first_name}}! Enjoy 20% off at {{business_name}} this month.", footer: STOP,
  },
  {
    systemKey: "payment_reminder", name: "Payment reminder", category: "payment_reminder", bestFor: "Friendly reminders before a due date",
    channel: "both", waCategory: "utility", setupMinutes: 2, recommendedChannel: "sms",
    body: "Hi {{first_name}}, a friendly reminder from {{business_name}} that your payment is due soon. Reply if you have any questions.",
    smsBody: "Hi {{first_name}}, a reminder from {{business_name}} that your payment is due soon.",
  },
  {
    systemKey: "post_service_follow_up", name: "Post-service follow-up", category: "post_service", bestFor: "Two days after a completed job",
    channel: "whatsapp", waCategory: "utility", setupMinutes: 2, recommendedChannel: "whatsapp",
    body: "Hi {{first_name}}, thanks again for choosing {{business_name}}. Is everything working well since our visit? Reply if you need anything.",
  },
  {
    systemKey: "event_invite", name: "Event invite", category: "event_invite", industry: "Events and creative services",
    bestFor: "Launches, tastings, open days", channel: "both", waCategory: "marketing", setupMinutes: 3, recommendedChannel: "whatsapp",
    body: "Hi {{first_name}}, you're invited! {{business_name}} is hosting an evening for our favourite customers. Reply YES to save your spot.",
    smsBody: "Hi {{first_name}}, you're invited to a customer evening at {{business_name}}. Reply YES to save a spot.", footer: STOP,
  },
  {
    systemKey: "new_service_announcement", name: "New service announcement", category: "announcement", bestFor: "Launching a new product or service",
    channel: "both", waCategory: "marketing", setupMinutes: 2, recommendedChannel: "whatsapp",
    body: "Hi {{first_name}}, something new at {{business_name}}! We've just launched a new service and you're among the first to hear. Reply to learn more.",
    smsBody: "Hi {{first_name}}, {{business_name}} has a new service. Reply to learn more.", footer: STOP,
  },
  {
    systemKey: "fitness_winback", name: "Fitness winback", category: "winback", industry: "Fitness",
    bestFor: "Members who stopped coming", channel: "whatsapp", waCategory: "marketing", setupMinutes: 2, recommendedChannel: "whatsapp",
    body: "Hi {{first_name}}, we've missed you at {{business_name}}! Come back this week and your first class is on us.", footer: STOP,
  },
  {
    systemKey: "retail_new_stock", name: "New stock alert", category: "promo", industry: "Retail",
    bestFor: "Regulars who like new arrivals", channel: "both", waCategory: "marketing", setupMinutes: 2, recommendedChannel: "whatsapp",
    body: "Hi {{first_name}}, new stock just arrived at {{business_name}}! Reply and we'll set your favourites aside before they sell out.",
    smsBody: "Hi {{first_name}}, new stock at {{business_name}}. Reply to reserve yours.", footer: STOP,
  },
  {
    systemKey: "healthcare_appointment_follow_up", name: "Appointment follow-up", category: "post_service", industry: "Healthcare-adjacent services",
    bestFor: "Checking in after an appointment (no clinical advice)", channel: "whatsapp", waCategory: "utility", setupMinutes: 2, recommendedChannel: "whatsapp",
    body: "Hi {{first_name}}, thank you for visiting {{business_name}}. If you'd like to book your next appointment or speak with our team, just reply here.",
  },
  {
    systemKey: "professional_consultation_follow_up", name: "Consultation follow-up", category: "enquiry_follow_up", industry: "Professional services",
    bestFor: "Prospects after a first call", channel: "whatsapp", waCategory: "utility", setupMinutes: 2, recommendedChannel: "whatsapp",
    body: "Hi {{first_name}}, thanks for speaking with {{business_name}}. Would you like us to send a proposal, or book a follow-up call?",
    buttons: [{ type: "quick_reply", text: "Send proposal" }, { type: "quick_reply", text: "Book a call" }],
  },
  {
    systemKey: "roofing_inspection_offer", name: "Roof inspection offer", category: "promo", industry: "Roofing",
    bestFor: "Before the rainy season", channel: "sms", setupMinutes: 2, recommendedChannel: "sms",
    body: "Hi {{first_name}}, rainy season is coming. {{business_name}} is offering free roof inspections this month. Reply YES to book. Reply STOP to opt out.",
  },
];

/** Industry → the six system templates seedDemo clones (§7.7). Unlisted industries use DEFAULT_SEED. */
export const DEFAULT_SEED = ["new_enquiry_follow_up", "review_request_whatsapp", "appointment_reminder_whatsapp", "birthday_offer", "referral_request", "rainy_day_promo"];
export const INDUSTRY_SEED: Record<string, string[]> = {
  "Beauty, grooming, and wellness": ["beauty_winback", "appointment_reminder_whatsapp", "review_request_whatsapp", "birthday_offer", "referral_request", "rainy_day_promo"],
  "Restaurant, cafe, or bar": ["restaurant_promo", "rainy_day_promo", "event_invite", "review_request_whatsapp", "birthday_offer", "referral_request"],
  "Home services": ["home_service_quote_request", "ac_servicing_reminder", "post_service_follow_up", "review_request_whatsapp", "payment_reminder", "new_enquiry_follow_up"],
  HVAC: ["ac_servicing_reminder", "home_service_quote_request", "post_service_follow_up", "review_request_whatsapp", "payment_reminder", "new_enquiry_follow_up"],
  Roofing: ["roofing_inspection_offer", "home_service_quote_request", "post_service_follow_up", "review_request_whatsapp", "payment_reminder", "new_enquiry_follow_up"],
  "Education or training": ["education_admissions_follow_up", "course_admissions_follow_up", "payment_reminder", "event_invite", "new_enquiry_follow_up", "referral_request"],
  "Real Estate": ["real_estate_lead_qualification", "open_house_follow_up", "new_enquiry_follow_up", "referral_request", "event_invite", "review_request_whatsapp"],
  Retail: ["retail_new_stock", "rainy_day_promo", "birthday_offer", "referral_request", "review_request_whatsapp", "new_service_announcement"],
  Fitness: ["fitness_winback", "birthday_offer", "referral_request", "event_invite", "review_request_whatsapp", "new_enquiry_follow_up"],
  "Healthcare-adjacent services": ["healthcare_appointment_follow_up", "appointment_reminder_whatsapp", "appointment_reminder_sms", "review_request_whatsapp", "payment_reminder", "new_enquiry_follow_up"],
  "Professional services": ["professional_consultation_follow_up", "new_enquiry_follow_up", "payment_reminder", "review_request_whatsapp", "referral_request", "event_invite"],
  "Events and creative services": ["event_invite", "new_enquiry_follow_up", "payment_reminder", "review_request_whatsapp", "referral_request", "new_service_announcement"],
};

export function systemTemplate(systemKey: string): SystemTemplate | undefined {
  return SYSTEM_TEMPLATES.find(template => template.systemKey === systemKey);
}
