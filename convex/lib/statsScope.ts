export const HOME_METRICS = [
  "enquiries_new", "replies", "campaigns_sent", "conversions", "reactivated", "opt_outs", "revenue",
] as const;

export const CAMPAIGN_ACTIVITY = "campaign:all";

export function statsDimension(dimension: string, scope: { branchId?: string; channel?: "sms" | "whatsapp" }) {
  const prefix = [scope.branchId && `branch:${scope.branchId}`, scope.channel && `channel:${scope.channel}`].filter(Boolean);
  return prefix.length ? [...prefix, dimension].join("|") : dimension;
}