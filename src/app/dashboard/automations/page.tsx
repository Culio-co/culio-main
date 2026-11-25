import type { Metadata } from "next"
import { Suspense } from "react"
import { AutomationsList } from "@/components/dashboard/automations"

export const metadata: Metadata = { title: "Automations · Culio" }

export default function Page() {
    return <Suspense><AutomationsList /></Suspense>
}
