import type { Metadata } from "next"
import { TemplateEditor } from "@/components/dashboard/templates"

export const metadata: Metadata = { title: "New template · Culio" }

export default async function Page({ searchParams }: { searchParams: Promise<{ channel?: string; category?: string }> }) {
    const { channel, category } = await searchParams
    return <TemplateEditor defaults={{ channel, category }} />
}
