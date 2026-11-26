import { linearGraph, type Graph } from "./graph";

// Appendix A system automations (gallery). Messages that start a conversation outside WhatsApp's
// 24-hour window use SMS, or a WhatsApp send that prefers the business's approved copy of a system
// template (`templateSystemKey`, resolved by createFromTemplate). Lead capture replies on WhatsApp
// because the customer has just written; question timeouts stay under 24 hours (20 h) so a
// timeout nudge still goes out inside the window.

export type SystemAutomation = {
  systemKey: string; name: string; category: string; description: string; channel: "whatsapp" | "sms" | "both";
  reentry: "never" | "after_completion" | "always"; graph: Graph;
};

const OPT_OUT = " Reply STOP to opt out.";

export const SYSTEM_AUTOMATIONS: SystemAutomation[] = [
  {
    systemKey: "lead_capture", name: "Lead capture", category: "lead_capture", channel: "whatsapp", reentry: "after_completion",
    description: "New enquiry from a QR code or chat link: thank them, ask what they need, assign it and follow up the next day.",
    graph: linearGraph([
      { id: "trigger", type: "trigger", config: { type: "capture_link" } },
      { id: "ask", type: "ask_question", config: { channel: "whatsapp", body: "Thanks for contacting {{business_name}}! Which service are you interested in?", saveAs: "service", expects: "text", timeoutMinutes: 1200 }, next: { reply: "save", timeout: "nudge" } },
      { id: "save", type: "update_contact", config: { field: "preferredService", fromContext: "service" } },
      { id: "assign", type: "assign_conversation", config: { userId: "auto" } },
      { id: "wait", type: "wait", config: { amount: 1, unit: "days" } },
      { id: "task", type: "create_task", config: { title: "Follow up with {{first_name}} about {{service}}", dueInMinutes: 0, assignee: "conversation_assignee" }, next: { default: "end" } },
      { id: "nudge", type: "send_whatsapp", config: { body: "Just checking in from {{business_name}}. Reply here whenever you're ready and we'll help." }, next: { default: "end" } },
      { id: "end", type: "stop" },
    ]),
  },
  {
    systemKey: "enquiry_follow_up", name: "Enquiry follow-up", category: "enquiry_follow_up", channel: "whatsapp", reentry: "after_completion",
    description: "No reply to a new enquiry after a day: send a friendly nudge and create a follow-up task.",
    graph: linearGraph([
      { id: "trigger", type: "trigger", config: { type: "inbound_message", firstMessageOnly: true } },
      { id: "ask", type: "ask_question", config: { channel: "whatsapp", body: "Thanks for your message! We'll get back to you shortly. Is there anything else we should know?", saveAs: "details", expects: "text", timeoutMinutes: 1200 }, next: { reply: "end", timeout: "nudge" } },
      { id: "nudge", type: "send_whatsapp", config: { body: "Hi {{first_name}}, just checking in from {{business_name}}. Do you still need help with your enquiry?" } },
      { id: "task", type: "create_task", config: { title: "Follow up enquiry from {{first_name}}", dueInMinutes: 60, assignee: "conversation_assignee" } },
      { id: "end", type: "stop" },
    ]),
  },
  {
    systemKey: "dormant_winback", name: "Dormant customer winback", category: "winback", channel: "sms", reentry: "always",
    description: "Customers inactive for 60 days get an offer, then a reminder three days later.",
    graph: linearGraph([
      { id: "trigger", type: "trigger", config: { type: "inactivity", days: 60, basis: "lastInteractionAt" } },
      { id: "offer", type: "send_sms", config: { body: "Hi {{first_name}}, we miss you at {{business_name}}! Book this week for 15% off." + OPT_OUT } },
      { id: "wait", type: "wait", config: { amount: 3, unit: "days" } },
      { id: "reminder", type: "send_sms", config: { body: "Last chance, {{first_name}}: your 15% off at {{business_name}} ends soon." + OPT_OUT } },
      { id: "end", type: "stop" },
    ]),
  },
  {
    systemKey: "appointment_reminder", name: "Appointment reminder", category: "appointment_reminder", channel: "sms", reentry: "always",
    description: "The day before an appointment (custom date field “appointment_date”): ask to confirm, and tell the team if they can't make it.",
    graph: linearGraph([
      { id: "trigger", type: "trigger", config: { type: "date_field", field: "custom.appointment_date", offsetDays: -1 } },
      { id: "ask", type: "ask_question", config: { channel: "sms", body: "Reminder: your appointment at {{business_name}} is tomorrow. Reply YES to confirm or NO to reschedule.", saveAs: "confirmation", expects: "choice", choices: ["YES", "NO"], timeoutMinutes: 720 }, next: { YES: "end", NO: "notify", timeout: "end" } },
      { id: "notify", type: "notify_team", config: { to: { permission: "inbox.manage" }, message: "{{first_name}} can't make tomorrow's appointment and wants to reschedule." }, next: { default: "end" } },
      { id: "end", type: "stop" },
    ]),
  },
  {
    systemKey: "review_request", name: "Review request", category: "review_request", channel: "sms", reentry: "always",
    description: "A day after a conversion, ask for a rating. Low ratings alert the team; high ratings get a review link.",
    graph: linearGraph([
      { id: "trigger", type: "trigger", config: { type: "conversion_recorded" } },
      { id: "wait", type: "wait", config: { amount: 1, unit: "days" } },
      { id: "ask", type: "ask_question", config: { channel: "sms", body: "Thanks for choosing {{business_name}}, {{first_name}}! How would you rate us from 1 to 5?", saveAs: "rating", expects: "text", timeoutMinutes: 2880 }, next: { reply: "check", timeout: "end" } },
      { id: "check", type: "condition", config: { contextKey: "rating", op: "gte", value: 4 }, next: { yes: "thanks", no: "alert" } },
      { id: "thanks", type: "send_sms", config: { body: "Thank you! It would mean a lot if you left {{business_name}} a review online." }, next: { default: "end" } },
      { id: "alert", type: "notify_team", config: { to: { permission: "inbox.manage" }, message: "{{first_name}} rated their visit {{rating}}/5. Please follow up." }, next: { default: "end" } },
      { id: "end", type: "stop" },
    ]),
  },
  {
    systemKey: "referral_prompt", name: "Referral prompt", category: "referral_request", channel: "sms", reentry: "always",
    description: "Seven days after a conversion, invite the customer to refer a friend.",
    graph: linearGraph([
      { id: "trigger", type: "trigger", config: { type: "conversion_recorded" } },
      { id: "wait", type: "wait", config: { amount: 7, unit: "days" } },
      { id: "ask", type: "send_sms", config: { body: "Hi {{first_name}}, know someone who'd love {{business_name}}? Share our number: you both get 10% off." + OPT_OUT } },
      { id: "end", type: "stop" },
    ]),
  },
  {
    systemKey: "birthday_offer", name: "Birthday offer", category: "birthday", channel: "sms", reentry: "always",
    description: "On a contact's birthday, send a gift.",
    graph: linearGraph([
      { id: "trigger", type: "trigger", config: { type: "date_field", field: "birthday", offsetDays: 0 } },
      { id: "offer", type: "send_sms", config: { body: "Happy birthday {{first_name}}! Enjoy 20% off at {{business_name}} this month." + OPT_OUT } },
      { id: "end", type: "stop" },
    ]),
  },
  {
    systemKey: "payment_reminder", name: "Payment reminder", category: "payment_reminder", channel: "sms", reentry: "always",
    description: "Two days before a payment is due (custom date field “payment_due_date”), send a friendly reminder.",
    graph: linearGraph([
      { id: "trigger", type: "trigger", config: { type: "date_field", field: "custom.payment_due_date", offsetDays: -2 } },
      { id: "remind", type: "send_sms", config: { body: "Hi {{first_name}}, a friendly reminder from {{business_name}} that your payment is due in two days." } },
      { id: "end", type: "stop" },
    ]),
  },
  {
    systemKey: "post_service_follow_up", name: "Post-service follow-up", category: "post_service", channel: "sms", reentry: "always",
    description: "Two days after a conversation is closed, check in.",
    graph: linearGraph([
      { id: "trigger", type: "trigger", config: { type: "conversation_closed" } },
      { id: "wait", type: "wait", config: { amount: 2, unit: "days" } },
      { id: "check", type: "send_sms", config: { body: "Hi {{first_name}}, thanks again for choosing {{business_name}}. Is everything going well? Just reply if you need anything." } },
      { id: "end", type: "stop" },
    ]),
  },
];

export function systemAutomation(systemKey: string) {
  return SYSTEM_AUTOMATIONS.find(item => item.systemKey === systemKey);
}
