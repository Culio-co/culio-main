import type { Metadata } from "next"
import type { Id } from "../../../../../convex/_generated/dataModel"
import { SegmentBuilder } from "@/components/dashboard/segments"

export const metadata: Metadata = { title: "Segment · Culio" }

export default async function Page({ params }: { params: Promise<{ segmentId: string }> }) {
    const { segmentId } = await params
    return <SegmentBuilder segmentId={segmentId as Id<"segments">} />
}
