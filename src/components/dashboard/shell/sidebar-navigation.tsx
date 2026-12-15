"use client"

import { animate, motion, useMotionValue, useReducedMotion } from "motion/react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useLayoutEffect, useRef, type PointerEvent } from "react"

import { isActive, navigation } from "@/lib/dashboard/nav"
import { cn } from "@/lib/utils"
import { useWorkspace } from "../kit/workspace"
import { SidebarNavigationIcon, sidebarToolColor } from "./sidebar-icons"

const groups = [
  { label: "Main", items: ["Home", "Inbox", "Contacts", "Analytics"] },
  { label: "Tools", items: ["Segments", "Campaigns", "Automations", "Templates", "Integrations"] },
  { label: "Other", items: ["Members", "Settings"] },
] as const

const destinations = navigation

type SidebarDestination = (typeof destinations)[number]

// Rows keep the expanded width while the rail narrows. Clipping keeps the icons stationary.
export const railRow = "w-[var(--sidebar-row-width,100%)]"
export const railMotion =
  "duration-350 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"

// Opening, text settles in from its icon one row after another; closing, it all tucks away at once.
const cascade = [
  "delay-[30ms]",
  "delay-[42ms]",
  "delay-[54ms]",
  "delay-[66ms]",
  "delay-[78ms]",
  "delay-[90ms]",
  "delay-[102ms]",
  "delay-[114ms]",
  "delay-[126ms]",
  "delay-[138ms]",
  "delay-[150ms]",
  "delay-[162ms]",
  "delay-[174ms]",
  "delay-[186ms]",
]
const railTextMotion = [
  "transition-[opacity,filter,translate] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
  "group-data-[collapsible=icon]:-translate-x-2 group-data-[collapsible=icon]:opacity-0 group-data-[collapsible=icon]:blur-xs",
  "group-data-[collapsible=icon]:delay-0 group-data-[collapsible=icon]:duration-150 group-data-[collapsible=icon]:ease-out",
].join(" ")
export const railText = (order = 0) =>
  cn(railTextMotion, cascade[Math.min(order, cascade.length - 1)])

const GLIDE = { type: "spring", visualDuration: 0.42, bounce: 0 } as const // the same spring the rail tooltip rides
const SETTLE = { type: "spring", visualDuration: 0.45, bounce: 0.18 } as const
const HOVER_GRACE = 90
export const highlightClassName = "pointer-events-none absolute inset-x-0 top-0 h-10 rounded-xl"
const getRowTop = (row: HTMLElement, nav: HTMLElement) =>
  row.getBoundingClientRect().top - nav.getBoundingClientRect().top

// One pill marks the current row and glides to the next; another follows the pointer between rows.
// Rows are the nav's links: the current one carries aria-current="page", and the nav gets data-glide once the pill is placed.
export function useRowGlide(activeKey: string | undefined, rowCount: number) {
  const reduced = useReducedMotion()
  const navRef = useRef<HTMLElement>(null)
  const hovered = useRef<HTMLElement | null>(null)
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const activePlaced = useRef(false)
  const hoverY = useMotionValue(0)
  const hoverOpacity = useMotionValue(0)
  const activeY = useMotionValue(0)
  const activeOpacity = useMotionValue(0)

  // One pill marks the current page and glides to the next one. Until it is placed, the row paints its own.
  useLayoutEffect(() => {
    const nav = navRef.current
    if (!nav) return
    nav.dataset.glide = ""
    const row = activeKey ? nav.querySelector<HTMLElement>('a[aria-current="page"]') : null
    if (!row) {
      activePlaced.current = false
      activeOpacity.jump(0)
      return
    }
    const top = getRowTop(row, nav)
    if (activePlaced.current && !reduced) animate(activeY, top, SETTLE)
    else activeY.jump(top)
    activeOpacity.jump(1)
    activePlaced.current = true
    if (hovered.current === row) animate(hoverOpacity, 0, { duration: 0.15 })
  }, [activeKey, rowCount, reduced, activeY, activeOpacity, hoverOpacity])

  useEffect(
    () => () => {
      if (hoverTimer.current) clearTimeout(hoverTimer.current)
    },
    [],
  )

  // The hover highlight is one pill too, so it slides between rows instead of blinking on each.
  function onPointerOver(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === "touch") return
    const row = event.target instanceof Element ? event.target.closest<HTMLElement>("a") : null
    if (!row || row === hovered.current) return
    if (hoverTimer.current) clearTimeout(hoverTimer.current)
    hovered.current = row
    if (row.hasAttribute("data-sidebar-tool")) {
      hoverOpacity.jump(0)
      return
    }
    if (row.getAttribute("aria-current") === "page") {
      animate(hoverOpacity, 0, { duration: 0.15 })
      return
    }
    const top = getRowTop(row, event.currentTarget)
    if (hoverOpacity.get() < 0.2 || reduced) hoverY.jump(top)
    else animate(hoverY, top, GLIDE)
    animate(hoverOpacity, 1, { duration: 0.15 })
  }

  function onPointerOut(event: PointerEvent<HTMLElement>) {
    const row = hovered.current
    if (!row || (event.relatedTarget instanceof Node && row.contains(event.relatedTarget))) return
    hovered.current = null
    if (hoverTimer.current) clearTimeout(hoverTimer.current)
    hoverTimer.current = setTimeout(() => animate(hoverOpacity, 0, { duration: 0.2 }), HOVER_GRACE)
  }

  return {
    navRef,
    onPointerOver,
    onPointerOut,
    activeStyle: { y: activeY, opacity: activeOpacity },
    hoverStyle: { y: hoverY, opacity: hoverOpacity },
  }
}

export function SidebarNavigation({
  inboxLabel,
  exclude,
  onNavigate,
}: {
  inboxLabel?: string
  exclude?: readonly string[]
  onNavigate?: () => void
}) {
  const path = usePathname()
  const { can } = useWorkspace()
  const visibleGroups = groups
    .map((group) => ({
      label: group.label,
      items: group.items.flatMap((label) => {
        const item = destinations.find((destination) => destination.label === label)
        if (!item || exclude?.includes(item.href) || (item.permission && !can(item.permission)))
          return []
        return [item]
      }),
    }))
    .filter((group) => group.items.length > 0)
  const rows = visibleGroups.flatMap((group) => group.items)
  const isCurrent = (item: SidebarDestination) =>
    isActive(path, item.href)
  const activeItem = rows.find(isCurrent)
  const activeHref = activeItem?.href
  const activeToolColor = sidebarToolColor(activeItem?.label)
  const rowCount = rows.length

  const { navRef, onPointerOver, onPointerOut, activeStyle, hoverStyle } = useRowGlide(activeHref, rowCount)

  return (
    <nav
      ref={navRef}
      aria-label="Workspace"
      className="relative grid gap-3"
      onPointerOver={onPointerOver}
      onPointerOut={onPointerOut}
    >
      <motion.span
        aria-hidden="true"
        className={cn(
          highlightClassName,
          activeToolColor,
          activeToolColor ? "bg-(--sidebar-tool-color)/15" : "bg-primary/10",
        )}
        style={activeStyle}
      />
      <motion.span
        aria-hidden="true"
        className={cn(highlightClassName, "bg-sidebar-accent")}
        style={hoverStyle}
      />
      {visibleGroups.map(({ label, items }, index) => {
        const first = rows.indexOf(items[0])

        return (
          <div key={label} className={cn("relative min-w-0", index > 0 && "pt-3.25")}>
            {index > 0 && (
              // Collapsing hides the group label, so the divider settles into the middle of the gap it leaves.
              <span
                aria-hidden="true"
                className={cn(
                  "absolute inset-x-0 top-0 h-1 border-t bg-background transition-transform",
                  "group-data-[collapsible=icon]:translate-y-3",
                  railMotion,
                )}
              />
            )}
            {label !== "Main" && (
              <p
                aria-hidden="true"
                // Align with the left edge of the glyph icons.
                className={cn(
                  "mb-1 px-4 text-xs/5 font-medium whitespace-nowrap text-muted-foreground uppercase",
                  railText(first + 1),
                )}
              >
                {label}
              </p>
            )}
            <ul aria-label={label} className="grid gap-0.5">
              {items.map((item, offset) => (
                <SidebarNavigationItem
                  key={item.href}
                  item={item}
                  active={isCurrent(item)}
                  position={first + offset + 1}
                  inboxLabel={inboxLabel}
                  onNavigate={onNavigate}
                />
              ))}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}

function SidebarNavigationItem({
  item,
  active,
  position,
  inboxLabel,
  onNavigate,
}: {
  item: SidebarDestination
  active: boolean
  position: number
  inboxLabel?: string
  onNavigate?: () => void
}) {
  const isInbox = item.label === "Inbox"
  const toolColor = sidebarToolColor(item.label)

  return (
    <li className="min-w-0">
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        aria-label={isInbox ? inboxLabel : undefined}
        data-rail-tip={item.label}
        data-sidebar-tool={toolColor ? "" : undefined}
        onClick={onNavigate}
        className={cn(
          "relative block h-10 overflow-hidden rounded-xl text-sm transition-colors duration-150",
          toolColor,
          active
            ? cn(
                "font-medium in-data-glide:bg-transparent",
                toolColor ? "bg-(--sidebar-tool-color)/15 text-foreground" : "bg-primary/10 text-primary",
              )
            : cn(
                "text-muted-foreground",
                toolColor ? "hover:text-foreground" : "hover:text-sidebar-accent-foreground",
              ),
        )}
      >
        {/* Badges on the right keep the same inset as the glyphs on the left. */}
        <span className={cn("flex h-full items-center gap-2.5 pr-5.25 pl-4", railRow)}>
          <span className="grid size-6 shrink-0 place-items-center">
            <SidebarNavigationIcon label={item.label} fallback={item.icon} />
          </span>
          <span className={cn("flex min-w-0 flex-1 items-center gap-2.5", railText(position))}>
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
          </span>
        </span>
      </Link>
    </li>
  )
}
