export const analyticsSections = {
  inbox: { title: "Inbox performance", feature: "standard_analytics" },
  "lead-sources": { title: "Lead sources", feature: "standard_analytics" },
  automations: { title: "Automations", feature: "standard_analytics" },
  segments: { title: "Segments", feature: "advanced_analytics" },
  revenue: { title: "Revenue and attribution", feature: "advanced_analytics" },
  costs: { title: "Channel costs", feature: "advanced_analytics" },
} as const;
export type AnalyticsSection = keyof typeof analyticsSections;

export function isAnalyticsSection(value: string): value is AnalyticsSection {
  return Object.prototype.hasOwnProperty.call(analyticsSections, value);
}
