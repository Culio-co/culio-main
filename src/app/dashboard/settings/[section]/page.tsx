import { notFound } from "next/navigation"
import { SampleDataSettings } from "@/components/dashboard/home/sample-data"
import { NotificationSettings } from "@/components/dashboard/notifications/settings"
import { ProfileSettings } from "@/components/dashboard/settings/profile"
import { BranchSettings } from "@/components/dashboard/settings/branches"
import { TeamSettings } from "@/components/dashboard/settings/team"
import { MessagingSettings } from "@/components/dashboard/settings/messaging"
import { ConsentSettings } from "@/components/dashboard/settings/consent"
import { Placeholder } from "@/components/dashboard/shell/placeholder"

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params
  switch (section) {
    case "business": return <ProfileSettings />
    case "branches": return <BranchSettings />
    case "team": return <TeamSettings />
    case "messaging": return <MessagingSettings />
    case "consent": return <ConsentSettings />
    case "data": return <SampleDataSettings />
    case "custom-fields": return <Placeholder title="Custom fields" />
    case "notifications": return <NotificationSettings />
    case "security": return <Placeholder title="Security" />
    default: notFound()
  }
}
