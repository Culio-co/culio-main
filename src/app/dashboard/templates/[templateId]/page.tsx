import type { Metadata } from "next"
import type { Id } from "../../../../../convex/_generated/dataModel"
import { TemplateEditor } from "@/components/dashboard/templates"

export const metadata: Metadata = { title: "Template · Culio" }

export default async function Page({ params }: { params: Promise<{ templateId: string }> }) {
    const { templateId } = await params
    return <TemplateEditor templateId={templateId as Id<"templates">} />
}
