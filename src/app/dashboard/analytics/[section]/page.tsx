import { notFound } from "next/navigation"
import { CampaignPerformance } from "@/components/dashboard/analytics/campaigns"
import { AnalyticsSectionReport } from "@/components/dashboard/analytics/section-report"
import { isAnalyticsSection } from "../../../../../convex/analytics/sections"

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params
  if (section === "campaigns") return <CampaignPerformance />
  if (!isAnalyticsSection(section)) notFound()
  return <AnalyticsSectionReport section={section} />
}
