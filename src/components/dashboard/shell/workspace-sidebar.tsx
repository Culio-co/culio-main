"use client"

import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react"
import { usePathname, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Sidebar, SidebarContent, SidebarFooter, useSidebar } from "@/components/ui/sidebar"
import { isActive } from "@/lib/dashboard/nav"
import { cn } from "@/lib/utils"

import type { Id } from "../../../../convex/_generated/dataModel"
import { ConversationList } from "../inbox/conversation-list"
import { useWorkspace } from "../kit/workspace"

import { SidebarCreateMenu } from "./sidebar-actions"
import { SidebarIcon } from "./sidebar-icons"
import { SidebarModeSwitch } from "./sidebar-mode-switch"
import { SidebarNavigation, railRow, railText } from "./sidebar-navigation"
import { SidebarPlan } from "./sidebar-plan"
import { SidebarRailTooltip } from "./sidebar-rail-tooltip"
import { SidebarSettingsNavigation } from "./sidebar-settings-navigation"

const INBOX = "/dashboard/inbox"

// Views sit side by side: going deeper (Settings, Inbox) slides in from the right, coming back slides in from the left.
type SidebarView = "navigation" | "settings" | "inbox"
const viewOrder: Record<SidebarView, number> = { navigation: 0, settings: 1, inbox: 2 }
const SLIDE = { type: "spring", visualDuration: 0.34, bounce: 0 } as const
const views: Variants = {
  enter: ({ direction, reduced }: ViewMotion) =>
    reduced ? { opacity: 0 } : { opacity: 0, x: 28 * direction, filter: "blur(2px)" },
  // Clear the filter once settled so it doesn't become a containing block for anything positioned inside.
  center: { opacity: 1, x: 0, filter: "blur(0px)", transitionEnd: { filter: "none" } },
  exit: ({ direction, reduced }: ViewMotion) =>
    reduced ? { opacity: 0 } : { opacity: 0, x: -28 * direction, filter: "blur(2px)" },
}
type ViewMotion = { direction: number; reduced: boolean }

const toggleIconMotion =
  "size-5.5 transition-[opacity,scale,filter] duration-250 ease-out motion-reduce:transition-none"

export function WorkspaceSidebar({
  inboxLabel,
}: {
  inboxLabel?: string
}) {
  const { isMobile, open, setOpen, setOpenMobile, toggleSidebar } = useSidebar()
  const collapsed = !isMobile && !open
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar"
  const closeMobile = isMobile ? () => setOpenMobile(false) : undefined
  const pathname = usePathname()
  const { can } = useWorkspace()
  const canInbox = can("inbox.manage")
  const inboxMode = canInbox && isActive(pathname, INBOX)
  // The conversation list needs the full sidebar; the rail and the mobile sheet keep the usual navigation.
  const showInbox = inboxMode && !collapsed && !isMobile
  // The inbox needs the full sidebar for its conversation list: entering it expands a collapsed sidebar,
  // and it can't be collapsed again until you leave.
  useEffect(() => {
    if (inboxMode && collapsed) setOpen(true)
  }, [inboxMode, collapsed, setOpen])
  const settingsMode = can("settings.manage") && isActive(pathname, "/dashboard/settings")
  const selected = inboxMode
    ? (pathname.slice(INBOX.length + 1).split("/")[0] || undefined) as Id<"conversations"> | undefined
    : undefined

  // Each side of the switch returns to wherever the user last was on that side.
  const params = useSearchParams()
  const [lastPaths, setLastPaths] = useState({ dashboard: "/dashboard", inbox: INBOX })
  const side = isActive(pathname, INBOX) ? "inbox" : "dashboard"
  const current = side === "inbox" && params.size ? `${pathname}?${params}` : pathname
  if (lastPaths[side] !== current) setLastPaths({ ...lastPaths, [side]: current })

  const view: SidebarView = showInbox ? "inbox" : settingsMode ? "settings" : "navigation"
  const reduced = !!useReducedMotion()
  const [shown, setShown] = useState({ view, direction: 1 })
  if (shown.view !== view)
    setShown({ view, direction: viewOrder[view] > viewOrder[shown.view] ? 1 : -1 })
  const viewMotion: ViewMotion = { direction: shown.direction, reduced }

  // Keep padding and row sizes stable so the icons stay centered as the sidebar changes width.
  return (
    <SidebarRailTooltip enabled={collapsed}>
      <Sidebar embedded collapsible="icon" id="dashboard-sidebar">
        <SidebarContent className="relative gap-2.5 overflow-x-hidden overscroll-contain p-3 group-data-[collapsible=icon]:overflow-y-auto">
          {canInbox && (
            <SidebarModeSwitch
              mode={inboxMode ? "inbox" : "dashboard"}
              dashboardHref={lastPaths.dashboard}
              inboxHref={lastPaths.inbox}
              inboxLabel={inboxLabel}
              onNavigate={closeMobile}
            />
          )}
          <AnimatePresence initial={false} mode="popLayout" custom={viewMotion}>
            <motion.div
              key={view}
              custom={viewMotion}
              variants={views}
              initial="enter"
              animate="center"
              exit="exit"
              transition={SLIDE}
              className={cn(
                "flex min-w-0 flex-col gap-2.5",
                view === "inbox" && "-mx-3 min-h-0 flex-1 border-t border-sidebar-border",
              )}
            >
              {view === "inbox" ? (
                <ConversationList selected={selected} className="bg-transparent" />
              ) : view === "settings" ? (
                <SidebarSettingsNavigation onNavigate={closeMobile} />
              ) : (
                <>
                  <SidebarCreateMenu collapsed={collapsed} onNavigate={closeMobile} />
                  <SidebarNavigation
                    inboxLabel={inboxLabel}
                    exclude={canInbox ? [INBOX] : undefined}
                    onNavigate={closeMobile}
                  />
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </SidebarContent>

        <SidebarFooter className="shrink-0 gap-2 p-3">
          <div
            className={cn(
              railRow,
              railText(8),
              "transition-[opacity,filter,translate,visibility] empty:hidden group-data-[collapsible=icon]:invisible",
            )}
          >
            {!showInbox && <SidebarPlan />}
          </div>

          {!isMobile && (
            <Button size="md"
              variant="ghost"
              className={cn(
                "ml-2.5 size-10 rounded-lg px-0 text-muted-foreground motion-safe:active:scale-90",
                "hover:bg-transparent hover:text-muted-foreground dark:hover:bg-transparent",
                "aria-expanded:bg-transparent aria-expanded:text-muted-foreground",
              )}
              aria-label={toggleLabel}
              aria-controls="dashboard-sidebar"
              aria-expanded={open}
              data-rail-tip={toggleLabel}
              disabled={inboxMode}
              onClick={toggleSidebar}
            >
              <SidebarIcon
                name="collapse"
                className={cn(
                  toggleIconMotion,
                  "group-data-[collapsible=icon]:scale-75 group-data-[collapsible=icon]:opacity-0 group-data-[collapsible=icon]:blur-xs",
                )}
              />
              <SidebarIcon
                name="expand"
                className={cn(
                  toggleIconMotion,
                  "absolute scale-75 opacity-0 blur-xs",
                  "group-data-[collapsible=icon]:scale-100 group-data-[collapsible=icon]:opacity-100 group-data-[collapsible=icon]:blur-none",
                )}
              />
            </Button>
          )}
        </SidebarFooter>
      </Sidebar>
    </SidebarRailTooltip>
  )
}
