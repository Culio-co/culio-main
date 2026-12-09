"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  IconApi, IconBell, IconBuildingStore, IconDatabase, IconForms, IconLock, IconMapPin, IconMessage, IconShieldCheck, IconUsers,
  type Icon,
} from "@tabler/icons-react"
import { cn } from "@/lib/utils"

const groups: { label: string; sections: [string, string, Icon][] }[] = [
  { label: "Workspace", sections: [["business", "Business profile", IconBuildingStore], ["branches", "Branches", IconMapPin], ["team", "Team and roles", IconUsers]] },
  { label: "Messaging", sections: [["messaging", "Messaging", IconMessage], ["consent", "Consent and opt-out", IconShieldCheck], ["custom-fields", "Custom fields", IconForms]] },
  { label: "Account", sections: [["notifications", "Notifications", IconBell], ["security", "Security", IconLock], ["data", "Data", IconDatabase], ["api", "API and webhooks", IconApi]] },
]

const linkClassName = cn(
  "relative inline-flex h-9 shrink-0 items-center gap-2 rounded-t-lg px-3 text-sm whitespace-nowrap text-muted-foreground transition-colors",
  "hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
  "aria-[current=page]:bg-primary/8 aria-[current=page]:font-medium aria-[current=page]:text-primary",
  "aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-0 aria-[current=page]:after:-bottom-px aria-[current=page]:after:h-0.5 aria-[current=page]:after:bg-primary",
  "md:h-8 md:w-full md:rounded-lg md:px-2.5 md:hover:bg-muted/70 md:aria-[current=page]:after:hidden md:aria-[current=page]:hover:bg-primary/10",
)

export function SettingsNavigation() {
  const pathname = usePathname()
  return <aside className="min-w-0 px-4 pt-3 md:border-r md:border-sidebar-border md:px-3 md:pt-6 md:pb-6">
    <nav aria-label="Workspace settings" className="md:sticky md:top-6">
      <p className="hidden px-2.5 pb-4 text-base font-medium tracking-tight md:block">Settings</p>
      <div className="flex min-w-0 gap-1 overflow-x-auto border-b border-sidebar-border [scrollbar-width:none] md:grid md:gap-5 md:overflow-visible md:border-b-0">
        {groups.map(group => <div key={group.label} className="contents md:grid md:gap-0.5">
          <p className="hidden px-2.5 pb-1 text-[0.6875rem] font-medium tracking-wider text-muted-foreground uppercase md:block">{group.label}</p>
          {group.sections.map(([route, label, SectionIcon]) => {
            const href = "/dashboard/settings/" + route
            return <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className={cn(linkClassName, "group/link")}>
              <SectionIcon aria-hidden stroke={1.75} className="hidden size-4 shrink-0 text-muted-foreground group-aria-[current=page]/link:text-primary md:block" />
              {label}
            </Link>
          })}
        </div>)}
      </div>
    </nav>
  </aside>
}
