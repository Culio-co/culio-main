import type { Metadata } from "next"
import { Suspense } from "react"
import { CampaignsList } from "@/components/dashboard/campaigns"

export const metadata: Metadata = { title: "Campaigns · Culio" }

export default function Page() {
    return <Suspense><CampaignsList /></Suspense>
}
