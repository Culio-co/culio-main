import type { Metadata } from "next"
import { Suspense } from "react"
import { CaptureLinks } from "@/components/dashboard/channels"

export const metadata: Metadata = { title: "QR codes and links · Culio" }

export default function Page() {
    return <Suspense><CaptureLinks /></Suspense>
}
