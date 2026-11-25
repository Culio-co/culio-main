import type { Metadata } from "next"
import type { Id } from "../../../../../../convex/_generated/dataModel"
import { CaptureLinkDetail } from "@/components/dashboard/channels"

export const metadata: Metadata = { title: "QR code · Culio" }

export default async function Page({ params }: { params: Promise<{ linkId: string }> }) {
    const { linkId } = await params
    return <CaptureLinkDetail linkId={linkId as Id<"captureLinks">} />
}
