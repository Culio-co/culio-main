import { notFound } from "next/navigation"
import { SampleDataSettings } from "@/components/dashboard/home/sample-data"
import { AssignmentSettings } from "@/components/dashboard/inbox/assignment-settings"
import { NotificationSettings } from "@/components/dashboard/notifications/settings"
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
  if (section === "notifications") return <NotificationSettings />
  if (section === "data") return <SampleDataSettings />
  if (section === "messaging") return <AssignmentSettings />
  return <Placeholder title={section.replaceAll("-", " ").replace(/^./, (c) => c.toUpperCase())} />
}
