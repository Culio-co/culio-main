import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { IntegrationDetail } from "@/components/dashboard/integrations"
import { INTEGRATION_KEYS } from "@/components/dashboard/integrations/keys"

export const metadata: Metadata = { title: "Integration · Culio" }

export default async function Page({ params }: { params: Promise<{ key: string }> }) {
    const { key } = await params
    if (!INTEGRATION_KEYS.includes(key)) notFound()
    return <IntegrationDetail integrationKey={key} />
}
