import type { Metadata } from "next"
import { SegmentBuilder } from "@/components/dashboard/segments"

export const metadata: Metadata = { title: "New segment · Culio" }

export default function Page() {
    return <SegmentBuilder />
}
