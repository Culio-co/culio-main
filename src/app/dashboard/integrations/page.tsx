import type { Metadata } from "next"
import { IntegrationsList } from "@/components/dashboard/integrations"

export const metadata: Metadata = { title: "Integrations · Culio" }

export default function Page() {
    return <IntegrationsList />
}
