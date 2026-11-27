import type { Metadata } from "next"
import { ChannelSetup } from "@/components/dashboard/channels"

export const metadata: Metadata = { title: "WhatsApp · Channels · Culio" }

export default function Page() {
    return <ChannelSetup type="whatsapp" />
}
