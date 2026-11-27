import type { Metadata } from "next"
import { Suspense } from "react"
import { CampaignNew } from "@/components/dashboard/campaigns"

export const metadata: Metadata = { title: "New campaign · Culio" }

export default function Page() {
    return <Suspense><CampaignNew /></Suspense>
}
