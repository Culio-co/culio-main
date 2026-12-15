"use client"

import { IconLayoutDashboardFilled, IconMessageCircleFilled, type Icon } from "@tabler/icons-react"
import { motion, useReducedMotion } from "motion/react"
import Link from "next/link"

import { cn } from "@/lib/utils"

import { railMotion } from "./sidebar-navigation"

export type SidebarMode = "dashboard" | "inbox"

const PILL = { type: "spring", visualDuration: 0.38, bounce: 0.12 } as const

// Two-way switch between the workspace navigation and the inbox. The current side widens to show its label.
// The tabs are pinned to opposite corners rather than laid out with flex, so closing the rail can morph them
// into a stack (Inbox sliding under Dashboard) on the rail's own timing instead of snapping between row and column.
export function SidebarModeSwitch({
  mode,
  dashboardHref,
  inboxHref,
  inboxLabel,
  onNavigate,
}: {
  mode: SidebarMode
  dashboardHref: string
  inboxHref: string
  inboxLabel?: string
  onNavigate?: () => void
}) {
  return (
    <nav
      aria-label="Sidebar view"
      className={cn(
        // Radius is half the open height, so it stays concentric with the tabs in both states.
        "relative h-11 shrink-0 rounded-[calc(var(--spacing)*5.5)] bg-input/50 transition-[height] dark:bg-input/40",
        "group-data-[collapsible=icon]:h-21",
        railMotion,
      )}
    >
      <ModeTab
        side="start"
        label="Dashboard"
        icon={IconLayoutDashboardFilled}
        href={dashboardHref}
        active={mode === "dashboard"}
        onNavigate={onNavigate}
      />
      <ModeTab
        side="end"
        label="Inbox"
        icon={IconMessageCircleFilled}
        href={inboxHref}
        active={mode === "inbox"}
        ariaLabel={inboxLabel}
        badge={!!inboxLabel}
        onNavigate={onNavigate}
      />
    </nav>
  )
}

function ModeTab({
  side,
  label,
  icon: Glyph,
  href,
  active,
  ariaLabel,
  badge,
  onNavigate,
}: {
  side: "start" | "end"
  label: string
  icon: Icon
  href: string
  active: boolean
  ariaLabel?: string
  badge?: boolean
  onNavigate?: () => void
}) {
  const reduced = useReducedMotion()

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      aria-label={ariaLabel ?? label}
      data-rail-tip={label}
      onClick={onNavigate}
      className={cn(
        "absolute top-1 flex h-9 min-w-0 items-center justify-center rounded-full px-3 text-sm outline-none",
        "transition-[width,top,color] focus-visible:ring-2 focus-visible:ring-ring/50",
        // Open, the current tab takes 8/13 of the row (1.6 : 1); in the rail each tab fills the width, one above the other.
        side === "start" ? "left-1" : "right-1 group-data-[collapsible=icon]:top-11",
        "group-data-[collapsible=icon]:w-[calc(100%-var(--spacing)*2)] group-data-[collapsible=icon]:px-0",
        railMotion,
        // The current tab sits on top, so the other one tucks under its pill as they pass.
        active
          ? "z-1 w-[calc((100%-var(--spacing)*3)*8/13)] font-medium text-foreground"
          : "w-[calc((100%-var(--spacing)*3)*5/13)] text-muted-foreground hover:text-foreground",
      )}
    >
      {active && (
        <motion.span
          layoutId="sidebar-mode-pill"
          aria-hidden="true"
          transition={reduced ? { duration: 0 } : PILL}
          className="absolute inset-0 rounded-full bg-background shadow-xs ring-1 ring-foreground/5 dark:bg-muted-foreground/25 dark:ring-0"
        />
      )}
      <span className="relative flex min-w-0 items-center">
        <span className="relative grid size-5 shrink-0 place-items-center">
          <Glyph className="size-4.5" aria-hidden />
          {badge && !active && (
            <span
              aria-hidden="true"
              className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-primary ring-2 ring-muted dark:ring-transparent"
            />
          )}
        </span>
        {/* The label gives up its width when the tab is not current or the rail closes. */}
        <span
          aria-hidden="true"
          className={cn(
            "grid transition-[grid-template-columns,opacity,filter]",
            "group-data-[collapsible=icon]:grid-cols-[0fr] group-data-[collapsible=icon]:opacity-0 group-data-[collapsible=icon]:blur-xs",
            railMotion,
            active ? "grid-cols-[1fr] opacity-100" : "grid-cols-[0fr] opacity-0 blur-xs",
          )}
        >
          <span className="min-w-0 overflow-hidden">
            <span className="block pl-2 whitespace-nowrap">{label}</span>
          </span>
        </span>
      </span>
    </Link>
  )
}
