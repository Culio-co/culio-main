import type { Metadata } from "next"
import { SegmentsList } from "@/components/dashboard/segments"

export const metadata: Metadata = { title: "Segments · Culio" }

export default function Page() {
    return <SegmentsList />
}
