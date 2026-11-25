export const notificationKinds = [
  "enquiry.new", "hot_lead", "conversation_assigned", "sla_breached", "follow_up_due",
  "campaign_completed", "campaign_failed", "campaign_needs_approval", "template_rejected",
  "template_approved", "billing_issue", "low_sms_credits", "usage_limit", "automation_failure",
  "channel_disconnected", "import_completed", "export_ready", "contacts_bulk_completed", "member_joined",
] as const;

export type NotificationKind = typeof notificationKinds[number];
export type NotificationChoices = { inApp: boolean; email: boolean; whatsapp: boolean };
export type NotificationChannel = keyof NotificationChoices;

const emailDefaults = new Set<NotificationKind>([
  "billing_issue", "template_rejected", "automation_failure", "low_sms_credits",
]);

export function defaultNotificationChoices(kind: NotificationKind): NotificationChoices {
  return { inApp: true, email: emailDefaults.has(kind), whatsapp: false };
}

export const notificationLabels: Record<NotificationKind, string> = {
  "enquiry.new": "New enquiry",
  hot_lead: "New hot lead",
  conversation_assigned: "Conversation assigned",
  sla_breached: "Reply overdue",
  follow_up_due: "Follow-up due",
  campaign_completed: "Campaign completed",
  campaign_failed: "Campaign failed",
  campaign_needs_approval: "Campaign needs approval",
  template_rejected: "Template rejected",
  template_approved: "Template approved",
  billing_issue: "Billing issue",
  low_sms_credits: "Low SMS credits",
  usage_limit: "Usage limit",
  automation_failure: "Automation failure",
  channel_disconnected: "Channel disconnected",
  import_completed: "Contact import completed",
  export_ready: "Contact export ready",
  contacts_bulk_completed: "Bulk contact update completed",
  member_joined: "Team member joined",
};
