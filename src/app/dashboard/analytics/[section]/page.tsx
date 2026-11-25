import { notFound } from "next/navigation"
import { CampaignPerformance } from "@/components/dashboard/analytics/campaigns"
import { Placeholder } from "@/components/dashboard/shell/placeholder"

const sections = ["inbox", "lead-sources", "segments", "automations", "revenue", "costs"]

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params
  if (section === "campaigns") return <CampaignPerformance />
  if (!sections.includes(section)) notFound()
  return <Placeholder title={section.replaceAll("-", " ").replace(/^./, (c) => c.toUpperCase())} />
}
