"use client"

import { Toaster } from "@/components/ui/sonner"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState, type ReactNode } from "react"
import { useConvexAuth, useQuery, useMutation, useConvexConnectionState } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { IconSearch, IconPlus, IconDots, IconHelp, IconLock, IconMenu2 } from "@tabler/icons-react"
import { cn } from "@/lib/utils"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { navigation, createActions, isActive } from "@/lib/dashboard/nav"
import { authClient } from "@/lib/auth-client"
import { WorkspaceProvider, useWorkspace, useUpgradeGate, useRunAction, useWorkspacePaginatedQuery, useWorkspaceQuery } from "../kit/workspace"
import { SystemBanner } from "../kit/presentation"
import { BillingNotices } from "../billing/notices"
import { Sidebar, SidebarProvider, SidebarContent } from "@/components/ui/sidebar"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandItem,
} from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { openCulioSetupBooking } from "@/components/common/cal-trigger"
import { NotificationBell } from "./notification-bell"

type Current = FunctionReturnType<typeof api.workspace.queries.current>
export function DashboardShell({
  initial,
  initialTime,
  children,
}: {
  initial: Current
  initialTime: number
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
      <Link className="block p-6" href="/auth/signin">
        Sign in to your workspace
      </Link>
    )
  return (
    <WorkspaceProvider key={data.active.business._id} workspace={data.active} initialTime={initialTime}>
      <Shell businesses={data.businesses} channels={data.active.channelsSummary} billingNoticesAvailable={data.active.billingNoticesAvailable}>
        {children}
      </Shell>
    </WorkspaceProvider>
  )
}

function Shell({
  businesses,
  channels,
  billingNoticesAvailable,
  children,
}: {
  businesses: Current["businesses"]
  channels: NonNullable<Current["active"]>["channelsSummary"]
  billingNoticesAvailable?: boolean
  children: ReactNode
}) {
  const workspace = useWorkspace()
  const { business, businessId, can, member, entitlements } = workspace
  const router = useRouter()
  const path = usePathname()
  const upgrade = useUpgradeGate()
  const run = useRunAction()
  const switchBusiness = useMutation(api.workspace.mutations.setActiveBusiness)
  const [search, setSearch] = useState(false)
  const [more, setMore] = useState(false)
  const addBusiness = useMutation(api.workspace.mutations.addBusiness)
  const [adding, setAdding] = useState(false)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState("")
  const [profile, setProfile] = useState(false)
  const [wide, setWide] = useState(false)
  const connection = useConvexConnectionState()
  const inbox = useWorkspaceQuery(api.inbox.queries.counts, can("inbox.manage") ? { now: workspace.now } : "skip")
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
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setSearch((open) => !open)
      }
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [])
  const items = navigation.filter((item) => !item.permission || can(item.permission))
  const section = navigation.find((item) => isActive(path, item.href))
  const allowed = !section?.permission || can(section.permission)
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
        <item.icon size={19} aria-hidden />
        {item.href === "/dashboard/inbox" && <span className="absolute -top-2 -right-3 lg:hidden">{inboxBadge}</span>}
      </span>
      <span className={compact && !wide ? "sr-only lg:not-sr-only" : undefined}>{item.label}</span>{item.href === "/dashboard/inbox" && <span className="ml-auto hidden lg:inline-flex">{inboxBadge}</span>}
    </Link>
  )
  const main = items.filter((i) => ["Home", "Inbox", "Contacts", "Campaigns"].includes(i.label))
  const banners: ReactNode[] = []
  const pendingTemplates = useWorkspacePaginatedQuery(api.templates.queries.list,
    isActive(path, "/dashboard/campaigns") && can("templates.manage") ? { status: "submitted" } : "skip", 1)
  if (channels.some((c) => c.status === "disconnected"))
    banners.push(
      <SystemBanner key="channel" severity="critical">
        A channel is disconnected. {can("channels.manage") && <Link href="/dashboard/channels">View setup</Link>}
      </SystemBanner>,
    )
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
      <a className="sr-only focus:not-sr-only" href="#workspace-main">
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
            <button
              aria-label="Search workspace"
              title="Search (Ctrl or ⌘ K)"
              className="grid size-10 shrink-0 place-items-center rounded-md hover:bg-muted md:size-9"
              onClick={() => setSearch(true)}
            >
              <IconSearch size={19} />
            </button>
            {!!actions.length && (
              <Popover>
                <PopoverTrigger render={<Button variant="bevel" className="min-h-10 shrink-0 md:min-h-0" aria-label="Create" />}>
                  <IconPlus size={16} />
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
                        <IconLock size={14} />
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
                <IconHelp size={19} />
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
                className="grid size-10 shrink-0 place-items-center rounded-full bg-muted md:size-8"
              >
                {member.name.charAt(0).toUpperCase()}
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
                      router.replace("/auth/signin")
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
          {pendingTemplates.results.length > 0 && <SystemBanner>
            Your WhatsApp template is pending approval.{" "}
            <Link href="/dashboard/templates" className="underline underline-offset-4">View templates</Link>
          </SystemBanner>}
          <Toaster />
          <main id="workspace-main" tabIndex={-1} className={inboxPage ? "flex min-h-80 flex-1 flex-col" : undefined}>
            {allowed ? children : <p className="p-6">Your role does not have access to {section?.label}.</p>}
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
              className="flex min-h-(--dashboard-nav-height) min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-xs aria-[current=page]:font-semibold aria-[current=page]:text-primary"
            >
              <span className="relative">
                <i.icon size={19} aria-hidden />
                {i.href === "/dashboard/inbox" && <span className="absolute -top-2 -right-3">{inboxBadge}</span>}
              </span>
              {i.label}
            </Link>
          ))}
          <SheetTrigger
            className="flex min-h-(--dashboard-nav-height) min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-xs"
          >
            <IconDots size={19} aria-hidden />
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
            <Button type="submit" variant="bevel" disabled={saving || !name.trim()}>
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
      <Dialog open={search} onOpenChange={setSearch}>
        <DialogContent><DialogTitle>Search workspace</DialogTitle>
        <Command>
          <CommandInput placeholder="Find a section…" />
          <CommandList>
            <CommandEmpty>No results</CommandEmpty>
            {items.map((i) => (
              <CommandItem
                key={i.href}
                onSelect={() => {
                  setSearch(false)
                  router.push(i.href)
                }}
              >
                {i.label}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
        </DialogContent>
      </Dialog>
    </div>
  )
}
