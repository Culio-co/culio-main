"use client"

import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { createActions } from "@/lib/dashboard/nav"
import { cn } from "@/lib/utils"
import { IconLock, IconPlus } from "@tabler/icons-react"
import Link from "next/link"
import { useState } from "react"
import { useUpgradeGate, useWorkspace } from "../kit/workspace"
import { railMotion } from "./sidebar-navigation"

export function SidebarCreateMenu({
  collapsed = false,
  mobile = false,
  onNavigate,
}: {
  collapsed?: boolean
  mobile?: boolean
  onNavigate?: () => void
}) {
  const { can, entitlements } = useWorkspace()
  const upgrade = useUpgradeGate()
  const [open, setOpen] = useState(false)
  const actions = createActions.filter((action) => !action.permission || can(action.permission))
  if (!actions.length) return null

  function close() {
    setOpen(false)
    onNavigate?.()
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            aria-label="New"
            data-rail-tip="New"
            className={cn(
              "h-10.5 w-full shrink-0 rounded-full px-0 [&>span]:gap-0",
              mobile && "size-9 text-sm md:hidden",
            )}
          />
        }
      >
        <IconPlus className="size-5" aria-hidden />
        {!mobile && (
          // The label gives up its width as the rail closes, so the plus ends up centred instead of jumping there.
          <span
            className={cn(
              "grid grid-cols-[1fr] transition-[grid-template-columns,opacity,filter]",
              "group-data-[collapsible=icon]:grid-cols-[0fr] group-data-[collapsible=icon]:opacity-0 group-data-[collapsible=icon]:blur-xs",
              railMotion,
            )}
          >
            <span className="min-w-0 overflow-hidden">
              <span className="block pl-1.5">New</span>
            </span>
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent
        align={mobile ? "end" : "start"}
        side={collapsed ? "right" : "bottom"}
        sideOffset={8}
        className="w-56 max-w-[calc(100vw-2rem)] gap-0.5 rounded-xl p-1.5 text-sm"
      >
        {actions.map(({ label, href, feature }) =>
          feature && !entitlements.features[feature] ? (
            <button
              key={label}
              type="button"
              className="flex min-h-8 items-center gap-2 rounded-md px-2 text-left hover:bg-muted focus-visible:outline-2
                         focus-visible:outline-ring"
              onClick={() => {
                close()
                upgrade({ message: label + " requires a different plan." })
              }}
            >
              <IconLock className="size-3.5" aria-hidden />
              {label}
            </button>
          ) : (
            <Link
              key={label}
              className="rounded-md px-2 py-1.5 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
              href={href}
              onClick={close}
            >
              {label}
            </Link>
          ),
        )}
      </PopoverContent>
    </Popover>
  )
}
