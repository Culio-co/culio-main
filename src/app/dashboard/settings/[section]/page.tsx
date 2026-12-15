import { notFound, redirect } from "next/navigation"
import { DataSettings } from "@/components/dashboard/settings/data"
import { CustomFieldSettings } from "@/components/dashboard/settings/custom-fields"
import { SecuritySettings } from "@/components/dashboard/settings/security"
import { NotificationSettings } from "@/components/dashboard/notifications/settings"
import { ProfileSettings } from "@/components/dashboard/settings/profile"
import { BranchSettings } from "@/components/dashboard/settings/branches"
import { MessagingSettings } from "@/components/dashboard/settings/messaging"
import { ConsentSettings } from "@/components/dashboard/settings/consent"
import { AccountProfileSettings } from "@/components/dashboard/settings/account-profile"

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params
  switch (section) {
    case "business": return <ProfileSettings />
    case "branches": return <BranchSettings />
    case "team": redirect("/dashboard/members")
    case "messaging": return <MessagingSettings />
    case "consent": return <ConsentSettings />
    case "data": return <DataSettings />
    case "custom-fields": return <CustomFieldSettings />
    case "profile": return <AccountProfileSettings />
    case "notifications": return <NotificationSettings />
    case "security": return <SecuritySettings />
    default: notFound()
  }
}
