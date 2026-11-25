import type { Metadata } from "next"
import type { Id } from "../../../../../../convex/_generated/dataModel"
import { CampaignBuilder } from "@/components/dashboard/campaigns"

export const metadata: Metadata = { title: "Edit campaign · Culio" }

export default async function Page({ params }: { params: Promise<{ campaignId: string }> }) {
    const { campaignId } = await params
    return <CampaignBuilder campaignId={campaignId as Id<"campaigns">} />
}
