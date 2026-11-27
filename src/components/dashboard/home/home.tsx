"use client"

import { ListSkeleton } from "@/components/dashboard/kit/states"

import Link from "next/link"
import { useConvexAuth, useMutation } from "convex/react"
import { useEffect, useState, type FormEvent } from "react"
import { IconCircleCheck, IconCircle } from "@tabler/icons-react"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import type { Permission } from "../../../../convex/core/permissions"
import { addDays, dayKey, diffDays, isDayKey, zonedParts } from "../../../../convex/lib/time"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { EmptyState, PageBody, PageHeader, SystemBanner } from "../kit/presentation"
import { useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "../kit/workspace"
import { HomeCharts } from "./home-charts"
import { AttentionQueue, Insights, MetricCards, QuickActions, RecentActivity, type Scope } from "./panels"
import { LoadSampleData, SampleWorkspace } from "./sample-data"

const steps = [
  ["profile", "Complete your business profile", "/dashboard/settings/business", "settings.manage"],
  ["channel", "Connect a live channel", deepLinks.whatsapp, "channels.manage"],
  ["contacts", "Import contacts", deepLinks.importContacts, "contacts.edit"],
  ["launch", "Launch your first campaign or automation", deepLinks.campaign(), "campaigns.manage"],
  ["team", "Invite a team member", deepLinks.invite, "team.manage"],
  ["review", "Add a review request automation", deepLinks.automation("review_request"), "automations.manage"],
] as const satisfies ReadonlyArray<readonly [string, string, string, Permission]>

const selectClass = "h-9 w-full rounded border border-input bg-background px-2"
type Preset = "1" | "7" | "30" | "90" | "custom"
type Range = { from: string; to: string }

export function Home() {
  const { businessId } = useWorkspace()
  return <WorkspaceHome key={businessId} />
}

function WorkspaceHome() {
  const { business, businessId, member, can, now } = useWorkspace()
  const setup = useWorkspaceQuery(api.home.queries.setup, {})
  const branches = useWorkspaceQuery(api.home.queries.branches, {})
  const welcome = useMutation(api.home.mutations.acknowledgeWelcome)
  const dismiss = useMutation(api.home.mutations.dismissSetup)
  const run = useRunAction()
  const { isAuthenticated } = useConvexAuth()
  const [showWelcome, setShowWelcome] = useState(!business.welcomeSeenAt && can("settings.manage"))
  useEffect(() => {
    if (isAuthenticated && showWelcome && !business.welcomeSeenAt) void run(() => welcome({ businessId }))
  }, [isAuthenticated, showWelcome, business.welcomeSeenAt, businessId, run, welcome])

  const [preset, setPreset] = useState<Preset>("7")
  const [customRange, setCustomRange] = useState<Range>()
  const [rangeError, setRangeError] = useState("")
  const [branch, setBranch] = useState<Id<"branches">>()
  const [channel, setChannel] = useState<Scope["channel"]>()
  const filtered = preset !== "7" || !!branch || !!channel
  function clearFilters() {
    setPreset("7")
    setCustomRange(undefined)
    setRangeError("")
    setBranch(undefined)
    setChannel(undefined)
  }
  const today = dayKey(now, business.timezone)
  const range = preset === "custom" && customRange ? customRange
    : { from: addDays(today, -(preset === "custom" ? 7 : Number(preset)) + 1), to: today }
  const branchId = branches?.some(item => item.id === branch) ? branch : undefined
  const scope = { branchId, channel }
  const report = { ...scope, ...range }
  const analytics = can("analytics.view")
  const summary = useWorkspaceQuery(api.home.queries.summary, analytics ? report : "skip")
  const attention = useWorkspaceQuery(api.home.queries.attention, { ...scope, now })
  const activity = useWorkspacePaginatedQuery(api.home.queries.activity, report, 10)
  const hasData = business.sampleDataLoaded || setup?.contacts || setup?.launch || !!activity.results.length
    || !!summary?.some(card => card.current || card.prior)
  const charts = useWorkspaceQuery(api.home.queries.charts, analytics && hasData ? report : "skip")
  const insights = useWorkspaceQuery(api.home.queries.insights, analytics && hasData ? report : "skip")
  const ready = !!setup && (!analytics || !!summary) && activity.status !== "LoadingFirstPage"
  const showSetup = !business.setupDismissedAt && (!setup || !Object.values(setup).every(Boolean))
  const { hour } = zonedParts(now, business.timezone)
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"

  function applyCustom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const from = String(form.get("from") ?? "")
    const to = String(form.get("to") ?? "")
    if (!isDayKey(from) || !isDayKey(to) || to > today || from > to || diffDays(from, to) >= 90) {
      setRangeError("Choose a date range of up to 90 days ending today or earlier.")
      return
    }
    setRangeError("")
    setCustomRange({ from, to })
  }

  return (
    <PageBody>
      <PageHeader title={`${greeting}, ${member.name.split(" ")[0]}`} description={business.name}
        actions={can("campaigns.manage") && <Button variant="bevel" nativeButton={false} render={<Link href={deepLinks.campaign()} />}>Create campaign</Button>} />
      {showWelcome && (
        <SystemBanner>
          Your first Culio workflow is ready. Track replies and enquiries here.{" "}
          <button className="ml-2 underline" onClick={() => setShowWelcome(false)}>Got it</button>
        </SystemBanner>
      )}
      <div className="grid min-w-0 gap-3 rounded-xl border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="grid gap-1 text-sm font-medium">Branch
            <select aria-label="Branch" className={selectClass} value={branchId ?? ""} onChange={event => setBranch((event.target.value || undefined) as Id<"branches"> | undefined)}>
              <option value="">All branches</option>
              {branches?.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">Date range
            <select aria-label="Date range" className={selectClass} value={preset} onChange={event => { setPreset(event.target.value as Preset); setRangeError("") }}>
              <option value="1">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option><option value="custom">Custom range</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">Channel
            <select aria-label="Channel" className={selectClass} value={channel ?? ""} onChange={event => {
              const value = event.target.value
              setChannel(value === "whatsapp" || value === "sms" ? value : undefined)
            }}>
              <option value="">All channels</option><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option>
            </select>
          </label>
        </div>
        {preset === "custom" && (
          <form className="flex flex-wrap items-end gap-3" onSubmit={applyCustom}>
            <label className="grid gap-1 text-sm">From<Input name="from" type="date" max={today} defaultValue={range.from} required /></label>
            <label className="grid gap-1 text-sm">To<Input name="to" type="date" max={today} defaultValue={range.to} required /></label>
            <Button type="submit" variant="outline">Apply dates</Button>
            {rangeError && <p role="alert" className="basis-full text-sm text-destructive">{rangeError}</p>}
          </form>
        )}
        {filtered && <div><Button type="button" variant="outline" size="sm" onClick={clearFilters}>Clear filters</Button></div>}
        {branchId && <p className="text-xs text-muted-foreground">Branch totals include activity recorded with a branch.</p>}
      </div>
      {business.sampleDataLoaded && <SampleWorkspace />}
      {!hasData && ready && (
        <EmptyState title="Your growth dashboard is ready"
          body="Connect WhatsApp, import contacts, or launch a starter campaign to see results here."
          actions={<>
            {showSetup && <a href="#setup" className={buttonVariants({ variant: "bevel" })}>Continue setup</a>}
            {can("contacts.edit") && <Link className={buttonVariants({ variant: "outline" })} href={deepLinks.importContacts}>Import contacts</Link>}
            {can("channels.manage") && <Link className={buttonVariants({ variant: "outline" })} href={deepLinks.whatsapp}>Connect WhatsApp</Link>}
            <LoadSampleData />
          </>} />
      )}
      {analytics && hasData && (summary ? <MetricCards cards={summary} scope={scope} /> : <ListSkeleton label="Loading metrics…" />)}
      <div className="grid min-w-0 gap-3 lg:grid-cols-2">
        <AttentionQueue rows={attention} />
        <RecentActivity entries={activity.results}
          pending={activity.status === "LoadingFirstPage" || activity.status === "LoadingMore"}
          more={activity.status === "CanLoadMore" || activity.status === "LoadingMore"}
          loadMore={() => activity.loadMore(10)} clearFilters={filtered ? clearFilters : undefined} />
      </div>
      {analytics && hasData && (
        <>
          {charts ? <HomeCharts data={charts} scope={scope} /> : <ListSkeleton label="Loading performance charts…" />}
          <Insights insights={insights} />
        </>
      )}
      <QuickActions />
      {showSetup && (
        <section id="setup" className="rounded-xl border bg-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Setup checklist</h2>
            {can("settings.manage") && <Button variant="ghost" onClick={() => run(() => dismiss({ businessId }))}>Dismiss</Button>}
          </div>
          {!setup ? <ListSkeleton label="Loading checklist…" /> : (
            <ul className="divide-y">
              {steps.map(([key, label, href, permission]) => {
                const done = setup[key]
                const Icon = done ? IconCircleCheck : IconCircle
                return (
                  <li key={key} className="flex items-center gap-3 py-3">
                    <Icon size={18} aria-hidden />
                    <span className="sr-only">{done ? "Complete" : "Incomplete"}</span>
                    {can(permission) && !done ? <Link className="underline-offset-4 hover:underline" href={href}>{label}</Link> : label}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
    </PageBody>
  )
}