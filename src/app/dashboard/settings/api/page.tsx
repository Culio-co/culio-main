import type { Metadata } from "next"
import { ApiSettings } from "@/components/dashboard/integrations"

export const metadata: Metadata = { title: "API and webhooks · Culio" }

export default function Page() {
    return <ApiSettings />
}
