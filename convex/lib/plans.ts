export const plans = ["trial", "starter", "growth", "pro", "business"] as const;
export type PlanKey = (typeof plans)[number];
export const TRIAL_DAYS = 14;
export const usageMeterLabels = { contacts: "Contacts", seats: "Team seats", activeAutomations: "Active automations" } as const;

// D5: sample sizes, visible in the contact-to-purchase flow while pricing is pending.
export const smsCreditPacks = [
  { id: "small", credits: 100 },
  { id: "medium", credits: 500 },
  { id: "large", credits: 1000 },
] as const;
const basic = ["campaign_builder", "saved_replies", "automations"] as const;
const growth = ["qr_capture", "review_referral_flows", "standard_analytics"] as const;
const advanced = [
  "advanced_analytics",
  "integrations",
  "role_permissions",
  "custom_fields",
  "api_webhooks",
  "multi_branch",
  "sla_tools",
  "advanced_automations",
] as const;
export const features = [...basic, ...growth, ...advanced, "live_channels", "segment_builder"] as const;
export type Feature = (typeof features)[number];
export const limitKeys = ["contacts", "seats", "activeAutomations", "branches", "businesses"] as const;
export type LimitKey = (typeof limitKeys)[number];
const limits = {
  trial: [100, 1, 1, 1, 1],
  starter: [1000, 2, 1, 1, 1],
  growth: [10000, 5, 10, 1, 1],
  pro: [50000, 15, null, 5, 1],
  business: [null, null, null, null, null],
} satisfies Record<PlanKey, (number | null)[]>;
export function catalog(plan: PlanKey) {
  const enabled = new Set<Feature>(basic);
  if (plan !== "trial" && plan !== "starter") enabled.add("segment_builder");
  if (plan !== "trial") enabled.add("live_channels");
  if (plan !== "starter") for (const key of growth) enabled.add(key);
  if (plan === "pro" || plan === "business") for (const key of advanced) enabled.add(key);
  return {
    features: Object.fromEntries(features.map((key) => [key, enabled.has(key)])) as Record<Feature, boolean>,
    limits: Object.fromEntries(limitKeys.map((key, i) => [key, limits[plan][i]])) as Record<
      LimitKey,
      number | null
    >,
  };
}
