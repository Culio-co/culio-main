import type { Metadata } from "next"
import type { Id } from "../../../../../convex/_generated/dataModel"
import { AutomationBuilder } from "@/components/dashboard/automations"

export const metadata: Metadata = { title: "Automation · Culio" }

export default async function Page({ params }: { params: Promise<{ automationId: string }> }) {
    const { automationId } = await params
    return <AutomationBuilder automationId={automationId as Id<"automations">} />
}
