import { notFound } from "next/navigation"
import { Placeholder } from "@/components/dashboard/shell/placeholder"
const sections = [
  "business",
  "branches",
  "team",
  "messaging",
  "consent",
  "custom-fields",
  "notifications",
  "security",
  "data",
]
export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params
  if (!sections.includes(section)) notFound()
  return <Placeholder title={section.replaceAll("-", " ").replace(/^./, (c) => c.toUpperCase())} />
}
