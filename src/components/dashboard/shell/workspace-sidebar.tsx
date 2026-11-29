"use client"


import { Button } from "@/components/ui/button"
import { Sidebar, SidebarContent, SidebarFooter, useSidebar } from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"

import { SidebarCreateMenu } from "./sidebar-actions"
import { SidebarIcon } from "./sidebar-icons"
import { SidebarNavigation, railRow, railText } from "./sidebar-navigation"
import { SidebarPlan } from "./sidebar-plan"
import { SidebarRailTooltip } from "./sidebar-rail-tooltip"

const toggleIconMotion =
  "size-5.5 transition-[opacity,scale,filter] duration-250 ease-out motion-reduce:transition-none"

export function WorkspaceSidebar({
  inboxLabel,
}: {
  inboxLabel?: string
}) {
  const { isMobile, open, setOpenMobile, toggleSidebar } = useSidebar()
  const collapsed = !isMobile && !open
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar"
  const closeMobile = isMobile ? () => setOpenMobile(false) : undefined

  // Keep padding and row sizes stable so the icons stay centered as the sidebar changes width.
  return (
    <SidebarRailTooltip enabled={collapsed}>
      <Sidebar embedded collapsible="icon" id="dashboard-sidebar">
        <SidebarContent className="gap-2.5 overflow-x-hidden overscroll-contain p-3 group-data-[collapsible=icon]:overflow-y-auto">
          <SidebarCreateMenu collapsed={collapsed} onNavigate={closeMobile} />
          <SidebarNavigation
            inboxLabel={inboxLabel}
            onNavigate={closeMobile}
          />
        </SidebarContent>

        <SidebarFooter className="shrink-0 gap-2 p-3">
          <div
            className={cn(
              railRow,
              railText(8),
              "transition-[opacity,filter,translate,visibility] empty:hidden group-data-[collapsible=icon]:invisible",
            )}
          >
            <SidebarPlan />
          </div>

          {!isMobile && (
            <Button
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
