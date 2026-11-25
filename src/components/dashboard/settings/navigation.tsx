"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

const sections = [
  ["business", "Business profile"], ["branches", "Branches"], ["team", "Team and roles"],
  ["messaging", "Messaging"], ["consent", "Consent and opt-out"], ["custom-fields", "Custom fields"],
  ["notifications", "Notifications"], ["security", "Security"], ["data", "Data"], ["api", "API and webhooks"],
]

export function SettingsNavigation() {
  const pathname = usePathname()
  return <nav aria-label="Workspace settings" className="flex w-full gap-1 overflow-x-auto md:flex-col">
    {sections.map(([route, label]) => {
      const href = "/dashboard/settings/" + route
      const active = pathname === href
      return <Link key={href} href={href} aria-current={active ? "page" : undefined}
        className={`whitespace-nowrap rounded-md px-3 py-2 text-sm hover:bg-muted ${active ? "bg-muted font-semibold" : "text-muted-foreground"}`}>{label}</Link>
    })}
  </nav>
}
