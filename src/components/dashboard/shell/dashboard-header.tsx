"use client"

import { IconBolt } from "@tabler/icons-react"
import Image from "next/image"
import Link from "next/link"
import { useRef } from "react"

import { openCulioSetupBooking } from "@/components/common/cal-trigger"
import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import { api } from "../../../../convex/_generated/api"
import { useRunAction, useWorkspace, useWorkspaceQuery } from "../kit/workspace"
import { AccountMenu } from "./account-menu"
import { DashboardSearch } from "./dashboard-search"
import { NotificationBell } from "./notification-bell"
import { SidebarCreateMenu } from "./sidebar-actions"
import { Separator } from "@/components/ui/separator"

export function DashboardHeader({ profileImage }: { profileImage?: string | null }) {
  const headerRef = useRef<HTMLElement>(null)

  return (
    <header
      ref={headerRef}
      className={cn(
        "grid h-14 shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1 px-1",
        "md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)] md:gap-3 md:px-2",
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <Link
          href="/dashboard"
          aria-label="Dashboard home"
          className="shrink-0 rounded-lg"
        >
          <Image
            src="/assets/culio-wordmark.svg"
            alt=""
            width={90}
            height={32}
            className="h-8 w-auto dark:hidden"
          />
          <Image
            src="/assets/culio-wordmark-dark.svg"
            alt=""
            width={90}
            height={32}
            className="hidden h-8 w-auto dark:block"
          />
        </Link>
      </div>

      <DashboardSearch />

      <div className="flex items-center justify-self-end gap-1 sm:gap-2">
        <SidebarCreateMenu mobile />
        <NotificationBell anchor={headerRef} />
        <HelpButton />
        <UpgradeButton />
        <Separator orientation="vertical" className="my-2.5 ml-0.5 mr-1" />
        <AccountMenu anchor={headerRef} profileImage={profileImage} />
      </div>
    </header>
  )
}

/** Shown only until the workspace finishes or dismisses setup. */
function HelpButton() {
  const { business } = useWorkspace()
  const run = useRunAction()
  const setup = useWorkspaceQuery(api.home.queries.setup, business.setupDismissedAt ? "skip" : {})

  if (!setup || Object.values(setup).every(Boolean)) return null

  return (
    <Button variant="secondary" size="md" aria-label="Help" onClick={() => run(openCulioSetupBooking)}>
      <svg viewBox="0 0 24 24" className="size-5.5" aria-hidden="true">
        <use href="/assets/icons/top-bar/help.svg#icon" />
      </svg>
      <span className="hidden lg:inline">Help</span>
    </Button>
  )
}

/** Trial is the free plan, so it covers both free and trialing workspaces, expired trials included. */
function UpgradeButton() {
  const { can, entitlements } = useWorkspace()
  if (entitlements.plan !== "trial" || !can("billing.view")) return null

  return (
    <Link href="/dashboard/billing/plans" aria-label="Upgrade" className={buttonVariants({ className: "gap-2 max-lg:px-2.5", size: "md" })}>
      <IconBolt className="size-5" aria-hidden="true" />
      <span className="hidden lg:inline">Upgrade</span>
    </Link>
  )
}
