"use client"

import { Toaster } from "@/components/ui/sonner"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useState, type ReactNode } from "react"
import { useConvexAuth, useQuery, useMutation, useConvexConnectionState } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { IconPlus, IconDots, IconHelp, IconLock, IconMenu2 } from "@tabler/icons-react"
import { cn } from "@/lib/utils"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { can as roleCan, ROLE_LABELS, ROLES } from "../../../../convex/core/permissions"
import { navigation, createActions, isActive } from "@/lib/dashboard/nav"
import { authClient } from "@/lib/auth-client"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { WorkspaceProvider, useWorkspace, useUpgradeGate, useRunAction, useWorkspaceQueryOutcome } from "../kit/workspace"
import { EmptyState, PageBody, SystemBanner } from "../kit/presentation"
import { BillingNotices } from "../billing/notices"
import { Sidebar, SidebarProvider, SidebarContent } from "@/components/ui/sidebar"
import { ProfileAvatar } from "@/components/ui/avatar"
import { Button, buttonVariants } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { openCulioSetupBooking } from "@/components/common/cal-trigger"
import { NotificationBell } from "./notification-bell"
import { DashboardSearch } from "./dashboard-search"

type Current = FunctionReturnType<typeof api.workspace.queries.current>
export function DashboardShell({
  initial,
  initialTime,
  profileImage,
  children,
}: {
  initial: Current
  initialTime: number
  profileImage?: string | null
  children: ReactNode
}) {
  const { isAuthenticated, isLoading } = useConvexAuth()
  const live = useQuery(api.workspace.queries.current, isAuthenticated ? {} : "skip")
  const data = live ?? initial
  if (!data.active)
    return (
      <div role="status" className="p-6">
        Workspace unavailable. <Link href="/onboarding">Continue onboarding</Link>
      </div>
    )
  if (!isLoading && !isAuthenticated)
    return (
      <Link className="block p-6" href="/sign-in">
        Sign in to your workspace
      </Link>
    )
  return (
    <WorkspaceProvider key={data.active.business._id} workspace={data.active} initialTime={initialTime}>
      <Shell businesses={data.businesses} channels={data.active.channelsSummary} billingNoticesAvailable={data.active.billingNoticesAvailable} profileImage={profileImage}>
        {children}
      </Shell>
    </WorkspaceProvider>
  )
}

function Shell({
  businesses,
  channels,
  billingNoticesAvailable,
  profileImage,
  children,
}: {
  businesses: Current["businesses"]
  channels: NonNullable<Current["active"]>["channelsSummary"]
  billingNoticesAvailable?: boolean
  profileImage?: string | null
  children: ReactNode
}) {
  const workspace = useWorkspace()
  const { business, businessId, can, member, entitlements } = workspace
  const router = useRouter()
  const path = usePathname()
  const upgrade = useUpgradeGate()
  const run = useRunAction()
  const switchBusiness = useMutation(api.workspace.mutations.setActiveBusiness)
  const [more, setMore] = useState(false)
  const addBusiness = useMutation(api.workspace.mutations.addBusiness)
  const [adding, setAdding] = useState(false)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState("")
  const [profile, setProfile] = useState(false)
  const [wide, setWide] = useState(false)
  const connection = useConvexConnectionState()
  const inboxResult = useWorkspaceQueryOutcome(api.inbox.queries.counts, can("inbox.manage") ? { now: workspace.now } : "skip")
  const inbox = inboxResult instanceof Error ? undefined : inboxResult
  const inboxTotal = (inbox?.unassigned ?? 0) + (inbox?.mineUnread ?? 0)
  const badgeValue = (count: number) => count > 99 ? "99+" : count
  const inboxLabel = inbox && inboxTotal > 0
    ? `Inbox, ${badgeValue(inbox.mineUnread)} unread assigned to you, ${badgeValue(inbox.unassigned)} unassigned`
    : undefined
  const inboxBadge = inboxTotal > 0 ? (
    <span aria-hidden className="rounded-full bg-primary px-1.5 text-[10px] leading-4 font-semibold text-primary-foreground">
      {badgeValue(inboxTotal)}
    </span>
  ) : null
  const items = navigation.filter((item) => !item.permission || can(item.permission))
  const section = navigation.find((item) => isActive(path, item.href))
  const permission = section?.permission
  const allowed = !permission || can(permission)
  const rolesWithAccess = permission ? ROLES.filter(role => roleCan(role, permission)).map(role => ROLE_LABELS[role]) : []
  const inboxPage = allowed && isActive(path, "/dashboard/inbox")
  const actions = createActions.filter((action) => !action.permission || can(action.permission))
  const navLink = (item: (typeof items)[number], compact = false) => (
    <Link
      key={item.href}
      href={item.href}
      aria-current={isActive(path, item.href) ? "page" : undefined}
      onClick={() => setMore(false)}
      aria-label={item.href === "/dashboard/inbox" ? inboxLabel : undefined}
      title={item.href === "/dashboard/inbox" ? inboxLabel ?? item.label : item.label}
      className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-muted aria-[current=page]:bg-accent aria-[current=page]:font-semibold aria-[current=page]:text-accent-foreground"
    >
      <span className="relative shrink-0">
        <item.icon className="size-4.75" aria-hidden />
        {item.href === "/dashboard/inbox" && <span className="absolute -top-2 -right-3 lg:hidden">{inboxBadge}</span>}
      </span>
      <span className={compact && !wide ? "sr-only lg:not-sr-only" : undefined}>{item.label}</span>{item.href === "/dashboard/inbox" && <span className="ml-auto hidden lg:inline-flex">{inboxBadge}</span>}
    </Link>
  )
  const main = items.filter((i) => ["Home", "Inbox", "Contacts", "Campaigns"].includes(i.label))
  const banners: ReactNode[] = []
  const pendingTemplates = useWorkspaceQueryOutcome(api.templates.queries.list,
    isActive(path, "/dashboard/campaigns") && can("templates.manage")
      ? { status: "submitted", paginationOpts: { cursor: null, numItems: 1 } } : "skip")
  const disconnected = channels.find(channel => channel.type === "whatsapp" && channel.status === "disconnected")
    ?? channels.find(channel => channel.status === "disconnected")
  if (disconnected) {
    banners.push(
      <SystemBanner key="channel" severity="critical">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{disconnected.type === "whatsapp" ? "WhatsApp" : "SMS"} is disconnected. Campaigns and inbox replies may be paused.</span>
          {can("channels.manage") && <>
            <Link className="font-medium underline" href={disconnected.type === "whatsapp" ? deepLinks.whatsapp : deepLinks.sms}>Reconnect</Link>
            <Link className="underline" href="/dashboard/channels">View setup</Link>
          </>}
        </div>
      </SystemBanner>,
    )
  }
  if (entitlements.plan === "trial" && (entitlements.trialEndsAt ?? Infinity) - workspace.now <= 3 * 86400000)
    banners.push(
      <SystemBanner key="trial" severity="warning">
        {entitlements.status === "trial_expired" ? "Your trial has ended." : "Your trial ends soon."}
      </SystemBanner>,
    )
  if (!channels.some((c) => c.provider !== "demo" && c.status === "connected"))
    banners.push(
      <SystemBanner key="demo">
        You are using the demo channel.{" "}
        {can("channels.manage") && (
          <Link className="underline" href="/dashboard/channels/whatsapp">
            Connect WhatsApp to message real customers.
          </Link>
        )}
      </SystemBanner>,
    )
  return (
    <div data-dashboard-shell className="min-h-dvh select-text bg-background text-foreground">
      <a className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:p-3 focus:underline" href="#workspace-main">
        Skip to content
      </a>
      <SidebarProvider
        className={cn(
          wide ? "[--sidebar-width:14rem]!" : "[--sidebar-width:3.75rem]! lg:[--sidebar-width:14rem]!",
          inboxPage && "h-dvh",
        )}
      >
        <Sidebar>
          <SidebarContent className="p-2">
            <Link href="/dashboard" className="p-3 font-semibold text-primary">
              C<span className={wide ? "" : "hidden lg:inline"}>ulio</span>
            </Link>
            <nav aria-label="Workspace">{items.map((i) => navLink(i, true))}</nav>
          </SidebarContent>
        </Sidebar>
        <div className={cn(
          "min-w-0 flex-1 pb-[calc(var(--dashboard-nav-height)+1px+env(safe-area-inset-bottom))] md:pb-0",
          inboxPage && "flex flex-col overflow-y-auto [&>*]:shrink-0",
        )}>
          <header className="flex min-h-14 items-center gap-1 border-b px-2 sm:gap-3 sm:px-5">
            <button
              aria-label="Toggle sidebar labels"
              aria-expanded={wide}
              className="hidden size-10 shrink-0 place-items-center rounded-md hover:bg-muted md:grid lg:hidden"
              onClick={() => setWide(!wide)}
            >
              <IconMenu2 />
            </button>
            <label className="min-w-0 flex-1">
              <span className="sr-only">Active business</span>
              <select
                value={businessId}
                className="min-h-11 max-w-full truncate bg-background font-medium"
                onChange={(e) => {
                  const id = e.target.value
                  if (id === "new") {
                    if (entitlements.limits.businesses === null) {
                      setAdding(true)
                      return
                    }
                    upgrade({ message: "Your plan has reached its business limit.", recommendedPlan: "business" })
                    return
                  }
                  void run(async () => {
                    await switchBusiness({ businessId: id as Id<"businesses"> })
                    router.replace("/dashboard")
                    router.refresh()
                  })
                }}
              >
                {businesses.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
                {can("billing.manage") && <option value="new">Add business</option>}
              </select>
            </label>
            <DashboardSearch />
            {!!actions.length && (
              <Popover>
                <PopoverTrigger render={<Button aria-label="Create" />}>
                  <IconPlus className="size-4" />
                  <span className="hidden sm:inline">Create</span>
                </PopoverTrigger>
                <PopoverContent>
                  {actions.map((a) =>
                    a.feature && !entitlements.features[a.feature] ? (
                      <button
                        className="flex items-center gap-2 p-1"
                        key={a.label}
                        onClick={() => upgrade({ message: a.label + " requires a different plan." })}
                      >
                        <IconLock className="size-3.5" />
                        {a.label}
                      </button>
                    ) : (
                      <Link className="block p-1" key={a.label} href={a.href}>
                        {a.label}
                      </Link>
                    ),
                  )}
                </PopoverContent>
              </Popover>
            )}
            <NotificationBell />
            <Popover>
              <PopoverTrigger aria-label="Help" className="grid size-10 shrink-0 place-items-center rounded-md hover:bg-muted md:size-9">
                <IconHelp className="size-4.75" />
              </PopoverTrigger>
              <PopoverContent>
                <Link href="/dashboard#setup">Setup guide</Link>
                <Link href="/contact">Contact support</Link>
                <button className="text-left" onClick={() => run(openCulioSetupBooking)}>
                  Book setup call
                </button>
              </PopoverContent>
            </Popover>
            <Popover>
              <PopoverTrigger
                aria-label="User menu"
                className="size-10 shrink-0 rounded-full md:size-8"
              >
                <ProfileAvatar seed={member.userId} src={profileImage} className="size-full" aria-hidden="true" />
              </PopoverTrigger>
              <PopoverContent>
                <button className="text-left" onClick={() => setProfile(true)}>
                  Profile
                </button>
                <button
                  className="text-left"
                  onClick={() =>
                    run(async () => {
                      const result = await authClient.signOut()
                      if (result.error) throw Error()
                      router.replace("/sign-in")
                      router.refresh()
                    })
                  }
                >
                  Sign out
                </button>
              </PopoverContent>
            </Popover>
          </header>
          {!connection.isWebSocketConnected && connection.hasEverConnected && (
            <SystemBanner>Reconnecting…</SystemBanner>
          )}
          {business.deletionRequestedAt !== undefined && <SystemBanner severity="warning">
            This workspace is read-only while support reviews its deletion request.
          </SystemBanner>}
          <BillingNotices ready={billingNoticesAvailable === true} />
          {banners.slice(0, 2)}
          {pendingTemplates && !(pendingTemplates instanceof Error) && pendingTemplates.page.length > 0 && <SystemBanner>
            Your WhatsApp template is pending approval.{" "}
            <Link href="/dashboard/templates" className="underline underline-offset-4">View templates</Link>
          </SystemBanner>}
          <Toaster />
          <main id="workspace-main" tabIndex={-1} className={inboxPage ? "flex min-h-80 flex-1 flex-col" : undefined}>
            {allowed ? children : <PageBody>
              <EmptyState title={`You don’t have access to ${section?.label ?? "this page"}`}
                body={`Roles with access include ${rolesWithAccess.join(", ")}. Ask the workspace owner or an admin for access.`}
                actions={<Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>Dashboard home</Link>} />
            </PageBody>}
          </main>
        </div>
      </SidebarProvider>
      <Sheet open={more} onOpenChange={setMore}>
        <nav
          aria-label="Mobile workspace"
          className="fixed inset-x-0 bottom-0 z-20 flex items-stretch border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          {main.map((i) => (
            <Link
              key={i.href}
              href={i.href}
              aria-current={isActive(path, i.href) ? "page" : undefined}
              aria-label={i.href === "/dashboard/inbox" ? inboxLabel : undefined}
              className="flex min-h-(--dashboard-nav-height) min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-xs aria-[current=page]:bg-accent aria-[current=page]:font-semibold aria-[current=page]:text-accent-foreground"
            >
              <span className="relative">
                <i.icon className="size-4.75" aria-hidden />
                {i.href === "/dashboard/inbox" && <span className="absolute -top-2 -right-3">{inboxBadge}</span>}
              </span>
              {i.label}
            </Link>
          ))}
          <SheetTrigger
            className="flex min-h-(--dashboard-nav-height) min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-xs"
          >
            <IconDots className="size-4.75" aria-hidden />
            More
          </SheetTrigger>
        </nav>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <SheetTitle>More sections</SheetTitle>
          {items.filter((i) => !main.includes(i)).map((i) => navLink(i))}
        </SheetContent>
      </Sheet>
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>
          <DialogTitle>Add business</DialogTitle>
          <form
            className="grid gap-3"
            onSubmit={async (e) => {
              e.preventDefault()
              if (saving) return
              setSaving(true)
              try {
                await run(async () => {
                  await addBusiness({ businessId, name })
                  setAdding(false)
                  router.replace("/dashboard")
                  router.refresh()
                })
              } finally {
                setSaving(false)
              }
            }}
          >
            <label>
              Business name
              <input
                required
                maxLength={120}
                value={name}
                className="block w-full rounded border p-2"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <p className="text-sm text-muted-foreground">
              Uses the location, time zone and currency of {business.name}.
            </p>
            <Button type="submit" loading={saving} disabled={!name.trim()}>
              Create business
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={profile} onOpenChange={setProfile}>
        <DialogContent>
          <DialogTitle>{member.name}</DialogTitle>
          <p>{member.email}</p>
          <p>
            {member.role} at {business.name}
          </p>
        </DialogContent>
      </Dialog>
    </div>
  )
}
