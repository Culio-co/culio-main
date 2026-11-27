import { AnalyticsFrame } from "@/components/dashboard/analytics/filters"

export default function AnalyticsLayout({ children }: { children: React.ReactNode }) {
  return <AnalyticsFrame>{children}</AnalyticsFrame>
}
