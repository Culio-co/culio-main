"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import type { ComponentType } from "react"
import { cn } from "@/lib/utils"
import { IconSettingsApi, IconSettingsConsent, IconSettingsCustomFields, IconSettingsData, IconSettingsLocation, IconSettingsMessaging, IconSettingsNotifications, IconSettingsProfile, IconSettingsSecurity, IconSettingsStore, type SettingsIconProps } from "./settings-icons"

export const settingsGroups: { label: string; sections: [string, string, ComponentType<SettingsIconProps>][] }[] = [
  { label: "Workspace", sections: [["business", "Business profile", IconSettingsStore], ["branches", "Branches", IconSettingsLocation]] },
  { label: "Messaging", sections: [["messaging", "Messaging", IconSettingsMessaging], ["consent", "Consent and opt-out", IconSettingsConsent], ["custom-fields", "Custom fields", IconSettingsCustomFields]] },
  { label: "Account", sections: [["profile", "Your profile", IconSettingsProfile], ["notifications", "Notifications", IconSettingsNotifications], ["security", "Security", IconSettingsSecurity], ["data", "Data", IconSettingsData], ["api", "API and webhooks", IconSettingsApi]] },
]

export const settingsHref = (route: string) => "/dashboard/settings/" + route

const linkClassName = cn(
  "relative inline-flex h-9 shrink-0 items-center rounded-t-lg px-3 text-sm whitespace-nowrap text-muted-foreground transition-colors",
  "hover:text-foreground",
  "aria-[current=page]:bg-primary/8 aria-[current=page]:font-medium aria-[current=page]:text-primary",
  "aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-0 aria-[current=page]:after:-bottom-px aria-[current=page]:after:h-0.5 aria-[current=page]:after:bg-primary",
)

// Phones only: from tablet width up the workspace sidebar lists these sections itself.
export function SettingsNavigation() {
  const pathname = usePathname()
  return <nav aria-label="Workspace settings" className="min-w-0 px-4 pt-3 md:hidden">
    <div className="flex min-w-0 gap-1 overflow-x-auto border-b border-sidebar-border [scrollbar-width:none]">
      {settingsGroups.flatMap(group => group.sections).map(([route, label]) => {
        const href = settingsHref(route)
        return <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className={linkClassName}>{label}</Link>
      })}
    </div>
  </nav>
}
