import { v, type Infer, type VLiteral, type VUnion } from "convex/values";

/** Union of string literals whose `Infer<>` is the literal union (spec §4). */
export const lit = <const T extends string>(...values: [T, ...T[]]) =>
  v.union(...values.map(value => v.literal(value))) as unknown as VUnion<T, Array<VLiteral<T, "required">>, "required", never>;

export const userId = v.string();
export const nullableUserId = v.union(v.string(), v.null());
export const channelType = lit("whatsapp", "sms");
export const role = lit("owner", "admin", "marketer", "agent", "analyst");
export const consentStatus = lit("granted", "service_only", "unknown", "do_not_message");
export const leadSource = lit("manual", "import", "qr", "whatsapp_link", "website", "instagram",
  "google_business", "ads", "referral", "api", "inbound", "sample");
export const lifecycleStage = lit("new_lead", "lead", "customer", "vip", "at_risk", "inactive");
export const leadTemperature = lit("hot", "warm", "cold");
export const purpose = lit("marketing", "service");
export const failureReason = lit("invalid_number", "opted_out", "no_consent", "whatsapp_unavailable",
  "template_not_approved", "window_closed", "insufficient_credits", "channel_disconnected",
  "plan_limit", "contact_deleted", "cancelled", "provider_error");
export const campaignGoal = lit("promo", "winback", "appointment_reminder", "enquiry_follow_up",
  "review_request", "referral_request", "event_invite", "announcement");
export const fieldValue = v.union(v.string(), v.number(), v.boolean(), v.null());

export type ChannelType = Infer<typeof channelType>;
export type Role = Infer<typeof role>;
export type ConsentStatus = Infer<typeof consentStatus>;
export type LeadSource = Infer<typeof leadSource>;
export type LifecycleStage = Infer<typeof lifecycleStage>;
export type LeadTemperature = Infer<typeof leadTemperature>;
export type Purpose = Infer<typeof purpose>;
export type FailureReason = Infer<typeof failureReason>;
export type CampaignGoal = Infer<typeof campaignGoal>;
export type FieldValue = Infer<typeof fieldValue>;
