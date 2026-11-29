"use client"

import { useConvexAuth, useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useLayoutEffect, useRef, type ReactNode } from "react"

import { buttonVariants } from "@/components/ui/button"
import { SidebarProvider } from "@/components/ui/sidebar"
import { Toaster } from "@/components/ui/sonner"
import { isActive, navigation } from "@/lib/dashboard/nav"
import { cn } from "@/lib/utils"

import { api } from "../../../../convex/_generated/api"
import { ROLE_LABELS, can as roleCan, ROLES } from "../../../../convex/core/permissions"
import { EmptyState, PageBody } from "../kit/presentation"
import { SetupChecklist } from "../home/setup-checklist"
import { useWorkspace, useWorkspaceQuery, useWorkspaceQueryOutcome, WorkspaceProvider } from "../kit/workspace"
import { DashboardHeader } from "./dashboard-header"
import { DashboardMobileNavigation } from "./dashboard-mobile-navigation"
import { ProgressiveBlur, useMoreBelow } from "./progressive-blur"
import { WorkspaceNotices } from "./workspace-notices"
import { WorkspaceSidebar } from "./workspace-sidebar"

type CurrentWorkspace = FunctionReturnType<typeof api.workspace.queries.current>

type DashboardShellProps = {
  initial: CurrentWorkspace
  initialTime: number
  profileImage?: string | null
  children: ReactNode
}

export function DashboardShell({
  initial,
  initialTime,
  profileImage,
  children,
}: DashboardShellProps) {
  const { isAuthenticated, isLoading } = useConvexAuth()
  const liveWorkspace = useQuery(api.workspace.queries.current, isAuthenticated ? {} : "skip")
  const { active, businesses } = liveWorkspace ?? initial

  if (!active) {
    return (
      <div role="status" className="p-6">
        Workspace unavailable. <Link href="/onboarding">Continue onboarding</Link>
      </div>
    )
  }

  if (!isLoading && !isAuthenticated) {
    return (
      <Link className="block p-6" href="/sign-in">
        Sign in to your workspace
      </Link>
    )
  }

  return (
    <WorkspaceProvider key={active.business._id} workspace={active} initialTime={initialTime}>
      <WorkspaceShell
        businesses={businesses}
        channels={active.channelsSummary}
        billingNoticesAvailable={active.billingNoticesAvailable}
        profileImage={profileImage}
      >
        {children}
      </WorkspaceShell>
    </WorkspaceProvider>
  )
}

type WorkspaceShellProps = {
  businesses: CurrentWorkspace["businesses"]
  channels: NonNullable<CurrentWorkspace["active"]>["channelsSummary"]
  billingNoticesAvailable?: boolean
  profileImage?: string | null
  children: ReactNode
}

function WorkspaceShell({
  businesses,
  channels,
  billingNoticesAvailable,
  profileImage,
  children,
}: WorkspaceShellProps) {
  const { business, can, now } = useWorkspace()
  const pathname = usePathname()
  const setup = useWorkspaceQuery(api.home.queries.setup, pathname === "/dashboard" && !business.setupDismissedAt ? {} : "skip")
  const showSetup = setup && !Object.values(setup).every(Boolean)
  const mainRef = useRef<HTMLElement>(null)
  const mainEndRef = useRef<HTMLDivElement>(null)
  const moreBelow = useMoreBelow(mainRef, mainEndRef)

  useLayoutEffect(() => {
    if (!window.location.hash) mainRef.current?.scrollTo(0, 0)
  }, [pathname])

  const result = useWorkspaceQueryOutcome(
    api.inbox.queries.counts,
    can("inbox.manage") ? { now } : "skip",
  )
  const inbox = result instanceof Error ? undefined : result
  const inboxTotal = (inbox?.unassigned ?? 0) + (inbox?.mineUnread ?? 0)
  const formatInboxCount = (count: number) => (count > 99 ? "99+" : count)
  const inboxLabel =
    inbox && inboxTotal > 0
      ? `Inbox, ${formatInboxCount(inbox.mineUnread)} unread assigned to you, ${formatInboxCount(inbox.unassigned)} unassigned`
      : undefined

  const section = navigation.find(({ href }) => isActive(pathname, href))
  const permission = section?.permission
  const allowed = !permission || can(permission)
  const inboxPage = allowed && isActive(pathname, "/dashboard/inbox")
  const rolesWithAccess = permission
    ? ROLES.filter((role) => roleCan(role, permission)).map((role) => ROLE_LABELS[role])
    : []
  const page = allowed ? (
    children
  ) : (
    <PageBody>
      <EmptyState
        title={`You don’t have access to ${section?.label ?? "this page"}`}
        body={`Roles with access include ${rolesWithAccess.join(", ")}. Ask the workspace owner or an admin for access.`}
        actions={
          <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>
            Dashboard home
          </Link>
        }
      />
    </PageBody>
  )

  return (
    <div
      data-dashboard-shell
      className="relative flex h-dvh flex-col overflow-hidden bg-background px-2 pb-2 text-foreground select-text sm:px-2.5 sm:pb-2.5"
    >
      <DashboardHeader profileImage={profileImage} />

      {/* Rows keep their expanded width while the rail clips them. The extra 1px is the sidebar border. */}
      <SidebarProvider
        className={cn(
          "relative min-h-0 flex-1 overflow-hidden rounded-2xl border bg-card md:rounded-3xl",
          "[--sidebar-row-width:calc(var(--sidebar-width)-1.5rem-1px)]",
          "[--sidebar-width:17rem]! [--sidebar-width-icon:calc(5.25rem+1px)]!",
        )}
      >
        <WorkspaceSidebar inboxLabel={inboxLabel} />

        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <main
            id="workspace-main"
            ref={mainRef}
            tabIndex={0}
            className={cn(
              "relative min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain",
              "focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
              pathname === "/dashboard" && "bg-background",
              showSetup && "[--home-bottom-padding:6rem]",
              inboxPage && "flex flex-col *:shrink-0",
            )}
          >
            <WorkspaceNotices
              channels={channels}
              billingNoticesAvailable={billingNoticesAvailable}
            />
            {inboxPage ? <div className="flex min-h-80 flex-1 flex-col">{page}</div> : page}
            <div ref={mainEndRef} aria-hidden="true" className="-mt-px h-px" />
          </main>

          {/* The gradient fades in when there is more content below the fold. */}
          <ProgressiveBlur
            className={cn(
              "invisible z-30 opacity-0 transition-[opacity,visibility] duration-300 motion-reduce:transition-none",
              moreBelow && "visible opacity-100",
            )}
          />
          {showSetup && <SetupChecklist progress={setup} />}
        </div>
      </SidebarProvider>

      <Toaster />

      <DashboardMobileNavigation
        businesses={businesses}
        billingNoticesAvailable={billingNoticesAvailable}
        inboxLabel={inboxLabel}
      />
    </div>
  )
}
