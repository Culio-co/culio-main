"use client"

import { Button, buttonVariants } from "@/components/ui/button"
import { TooltipProvider } from "@/components/ui/tooltip"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { cn } from "@/lib/utils"
import { useConvexAuth, useMutation } from "convex/react"
import Link from "next/link"
import { useEffect, useState } from "react"
import { api } from "../../../../convex/_generated/api"
import { addDays, dayKey } from "../../../../convex/lib/time"
import { EmptyState, SystemBanner } from "../kit/presentation"
import { useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "../kit/workspace"
import { HomeDateToolbar, type HomeDateFilter } from "./date-toolbar"
import { GrossVolumeChart } from "./gross-volume"
import { HomeCharts } from "./home-charts"
import { HomeGreeting, Insights, MetricCards } from "./panels"
import { RecentActivity, activityFooterThreshold } from "./recent-activity"
import { LoadSampleData, SampleWorkspace } from "./sample-data"
import { HomeSection } from "./section"

export function Home() {
  const { businessId } = useWorkspace()
  return (
    <TooltipProvider delay={240}>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-[calc(2*var(--section-pixel))] bg-background [--section-pixel:1px]">
        <HomeSection className="py-3.5">
          <HomeGreeting />
        </HomeSection>
        <WorkspaceHome key={businessId} />
      </div>
    </TooltipProvider>
  )
}

function WorkspaceHome() {
  const { business, businessId, can, now } = useWorkspace()
  const setup = useWorkspaceQuery(api.home.queries.setup, {})
  const welcome = useMutation(api.home.mutations.acknowledgeWelcome)
  const run = useRunAction()
  const { isAuthenticated } = useConvexAuth()
  const [showWelcome, setShowWelcome] = useState(!business.welcomeSeenAt && can("settings.manage"))
  useEffect(() => {
    if (isAuthenticated && showWelcome && !business.welcomeSeenAt) void run(() => welcome({ businessId }))
  }, [isAuthenticated, showWelcome, business.welcomeSeenAt, businessId, run, welcome])

  const [dateFilter, setDateFilter] = useState<HomeDateFilter>("7")
  const today = dayKey(now, business.timezone)
  const range = typeof dateFilter === "string"
    ? { from: addDays(today, 1 - Number(dateFilter)), to: today }
    : dateFilter
  const analytics = can("analytics.view")
  const summary = useWorkspaceQuery(api.home.queries.summary, analytics ? range : "skip")
  const grossVolume = useWorkspaceQuery(api.home.queries.grossVolume, analytics ? range : "skip")
  const activity = useWorkspacePaginatedQuery(api.home.queries.activity, range, activityFooterThreshold + 1)
  const hasData = business.sampleDataLoaded || setup?.contacts || setup?.launch || !!activity.results.length
    || !!summary?.some(card => card.current || card.prior)
  const charts = useWorkspaceQuery(api.home.queries.charts, analytics && hasData ? range : "skip")
  const insights = useWorkspaceQuery(api.home.queries.insights, analytics && hasData ? range : "skip")
  const ready = !!setup && (!analytics || !!summary) && activity.status !== "LoadingFirstPage"
  const showSetup = !business.setupDismissedAt && (!setup || !Object.values(setup).every(Boolean))

  return (
    <>
      <HomeSection className="py-2.5">
        <HomeDateToolbar filter={dateFilter} range={range} today={today} showComparison={analytics} onChange={setDateFilter} />
      </HomeSection>
      {showWelcome && (
        <HomeSection>
          <SystemBanner>
            Your first Culio workflow is ready. Track replies and enquiries here.{" "}
            <button className="ml-2 underline" onClick={() => setShowWelcome(false)}>Got it</button>
          </SystemBanner>
        </HomeSection>
      )}
      {business.sampleDataLoaded && <SampleWorkspace />}
      {analytics && (
        <HomeSection>
          <MetricCards cards={summary} filter={dateFilter} />
        </HomeSection>
      )}
      {!hasData && ready && (
        <HomeSection>
          <EmptyState title="Your growth dashboard is ready"
            body="Connect WhatsApp, import contacts, or launch a starter campaign to see results here."
            actions={<>
              {showSetup && <Button size="md" nativeButton={false} render={<a href="#setup" />}>Continue setup</Button>}
              {can("contacts.edit") && <Link className={buttonVariants({ size: "md", variant: "outline" })} href={deepLinks.importContacts}>Import contacts</Link>}
              {can("channels.manage") && <Link className={buttonVariants({ size: "md", variant: "outline" })} href={deepLinks.whatsapp}>Connect WhatsApp</Link>}
              <LoadSampleData />
            </>} />
        </HomeSection>
      )}
      <HomeSection>
        <div className="@container min-w-0">
          <div className={cn("grid min-w-0 gap-3", analytics && "@min-[53rem]:grid-cols-[minmax(0,7fr)_minmax(18rem,3fr)]")}>
            {analytics && <GrossVolumeChart data={grossVolume} />}
            <RecentActivity workspaceName={business.name} entries={activity.results}
              pending={activity.status === "LoadingFirstPage" || activity.status === "LoadingMore"}
              more={activity.status === "CanLoadMore" || activity.status === "LoadingMore"}
              loadMore={() => activity.loadMore(10)} clearFilters={dateFilter !== "7" ? () => setDateFilter("7") : undefined} />
          </div>
        </div>
      </HomeSection>
      {analytics && hasData && charts && <HomeCharts data={charts} />}
      {analytics && hasData && !!insights?.length && (
        <HomeSection>
          <Insights insights={insights} />
        </HomeSection>
      )}
    </>
  )
}
