import type { Metadata } from "next"
import { ChannelsOverview } from "@/components/dashboard/channels"

export const metadata: Metadata = { title: "Channels · Culio" }

export default function Page() {
    return <ChannelsOverview />
}
