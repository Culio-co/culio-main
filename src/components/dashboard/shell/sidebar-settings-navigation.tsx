"use client"

import { IconArrowLeft } from "@tabler/icons-react"
import { motion } from "motion/react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

import { settingsGroups, settingsHref } from "../settings/navigation"
import { highlightClassName, railMotion, railRow, railText, useRowGlide } from "./sidebar-navigation"

// While Settings is open the sidebar lists its sections in place of the workspace navigation.
export function SidebarSettingsNavigation({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  const sections = settingsGroups.flatMap((group) => group.sections)
  const activeHref = sections.map(([route]) => settingsHref(route)).find((href) => href === pathname)
  // The same gliding pills as the workspace navigation: one for the current section, one for hover.
  const { navRef, onPointerOver, onPointerOut, activeStyle, hoverStyle } = useRowGlide(
    activeHref,
    sections.length + 1,
  )

  return (
    <nav
      ref={navRef}
      aria-label="Workspace settings"
      className="relative grid gap-3"
      onPointerOver={onPointerOver}
      onPointerOut={onPointerOut}
    >
      <motion.span aria-hidden="true" className={cn(highlightClassName, "bg-primary/10")} style={activeStyle} />
      <motion.span aria-hidden="true" className={cn(highlightClassName, "bg-sidebar-accent")} style={hoverStyle} />
      <ul className="grid">
        <SettingsRow
          href="/dashboard"
          label="Settings"
          tip="Back to dashboard"
          ariaLabel="Back to dashboard"
          icon={<IconArrowLeft className="size-5" aria-hidden />}
          position={0}
          onNavigate={onNavigate}
          className="font-medium text-foreground"
        />
      </ul>

      {settingsGroups.map((group, index) => {
        // Rows count on from the back row so their labels settle in one after another.
        const first = 1 + settingsGroups.slice(0, index).reduce((total, { sections }) => total + sections.length, 0)
        return (
          <div key={group.label} className="relative min-w-0 pt-3.25">
            {/* Collapsing hides the group label, so the divider settles into the middle of the gap it leaves. */}
            <span
              aria-hidden="true"
              className={cn(
                "absolute inset-x-0 top-0 h-1 border-t bg-background transition-transform",
                "group-data-[collapsible=icon]:translate-y-3",
                railMotion,
              )}
            />
            <p
              aria-hidden="true"
              className={cn(
                "mb-1 px-4 text-xs/5 font-medium whitespace-nowrap text-muted-foreground uppercase",
                railText(first),
              )}
            >
              {group.label}
            </p>
            <ul aria-label={group.label} className="grid gap-0.5">
              {group.sections.map(([route, label, SectionIcon], offset) => {
                const href = settingsHref(route)
                return (
                  <SettingsRow
                    key={href}
                    href={href}
                    label={label}
                    active={pathname === href}
                    icon={<SectionIcon className="size-5.5" aria-hidden />}
                    position={first + offset + 1}
                    onNavigate={onNavigate}
                  />
                )
              })}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}

function SettingsRow({
  href,
  label,
  tip = label,
  ariaLabel,
  icon,
  active,
  position,
  onNavigate,
  className,
}: {
  href: string
  label: string
  tip?: string
  ariaLabel?: string
  icon: ReactNode
  active?: boolean
  position: number
  onNavigate?: () => void
  className?: string
}) {
  return (
    <li className="min-w-0">
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        aria-label={ariaLabel}
        data-rail-tip={tip}
        onClick={onNavigate}
        className={cn(
          "relative block h-10 overflow-hidden rounded-xl text-sm transition-colors duration-150",
          active
            ? "bg-primary/10 font-medium text-primary in-data-glide:bg-transparent"
            : "text-muted-foreground hover:text-sidebar-accent-foreground",
          className,
        )}
      >
        <span className={cn("flex h-full items-center gap-2.5 pr-5.25 pl-4", railRow)}>
          <span className="grid size-6 shrink-0 place-items-center">{icon}</span>
          <span className={cn("min-w-0 flex-1 truncate", railText(position))}>{label}</span>
        </span>
      </Link>
    </li>
  )
}
