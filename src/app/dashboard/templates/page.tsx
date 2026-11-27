import type { Metadata } from "next"
import { Suspense } from "react"
import { TemplatesLibrary } from "@/components/dashboard/templates"

export const metadata: Metadata = { title: "Templates · Culio" }

export default function Page() {
    return <Suspense><TemplatesLibrary /></Suspense>
}
