"use client"

import type { FunctionReturnType } from "convex/server"
import { api } from "../../../../convex/_generated/api"
import { LineSkeleton, Panel, StatCard, StatGrid, useWorkspaceQuery, type StatTint } from "@/components/dashboard/kit"
import { IconCalendarCheck, IconChecks, IconClock, IconMessage2, IconMessageCircleOff, IconRefresh, IconSend, IconTarget, IconUserPlus } from "@tabler/icons-react"
import type { ReactNode } from "react"
import { useReportScope } from "./filters"
import { number, percentage, rate, Trend, TrendSkeleton } from "./charts"

type Report = FunctionReturnType<typeof api.analytics.queries.overview>["current"]
type Totals = Report["totals"]
type Format = "count" | "rate" | "duration"

const tiles: { title: string; format: Format; value: (totals: Totals) => number | null; icon: ReactNode; tint: StatTint }[] = [
  { title: "Messages sent", format: "count", value: t => t.sent, icon: <IconSend />, tint: "orange" },
  { title: "Delivery rate", format: "rate", value: t => rate(t.delivered, t.sent), icon: <IconChecks />, tint: "sky" },
  { title: "Reply rate", format: "rate", value: t => rate(t.replies, t.delivered), icon: <IconMessage2 />, tint: "indigo" },
  { title: "Conversion rate", format: "rate", value: t => rate(t.conversions, t.delivered), icon: <IconTarget />, tint: "green" },
  { title: "Average first response", format: "duration", value: t => t.responses ? t.responseTimeMs / t.responses : null, icon: <IconClock />, tint: "slate" },
  { title: "New leads", format: "count", value: t => t.leads, icon: <IconUserPlus />, tint: "sky" },
  { title: "Reactivated customers", format: "count", value: t => t.reactivated, icon: <IconRefresh />, tint: "indigo" },
  { title: "Bookings or quotes", format: "count", value: t => t.bookings, icon: <IconCalendarCheck />, tint: "green" },
  { title: "Opt-out rate", format: "rate", value: t => rate(t.optOuts, t.delivered), icon: <IconMessageCircleOff />, tint: "red" },
]

function duration(ms: number) {
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return seconds + "s"
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return minutes + "m " + seconds % 60 + "s"
  return Math.floor(minutes / 60) + "h " + minutes % 60 + "m"
}

function display(value: number | null, format: Format) {
  if (format === "rate") return percentage(value)
  if (value === null) return "—"
  return format === "duration" ? duration(value) : number(value)
}

function Insights({ current, previous }: { current: Report; previous: Report | null }) {
  const { sent, delivered, replies, conversions, leads } = current.totals
  const busiest = current.trend.reduce((best, day) => day.sent > best.sent ? day : best)
  const insights = []
  if (busiest.sent) insights.push(`${busiest.day} was the busiest send day with ${number(busiest.sent)} of ${number(sent)} messages.`)
  if (delivered) insights.push(`${number(delivered)} deliveries generated ${number(replies)} replies and ${number(conversions)} conversions.`)
  if (previous && leads !== previous.totals.leads) {
    const delta = leads - previous.totals.leads
    insights.push(`The workspace recorded ${number(Math.abs(delta))} ${delta > 0 ? "more" : "fewer"} leads than in the previous period.`)
  } else if (leads) insights.push(`The workspace recorded ${number(leads)} new leads in this period.`)
  return <Panel title="Insights" bodyClassName="py-1 sm:py-1">
    {insights.length ? <ul className="divide-y divide-edge text-sm">{insights.map(text => <li className="flex items-start gap-2.5 py-3" key={text}>
      <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />{text}
    </li>)}</ul>
      : <p className="py-3 text-sm text-muted-foreground">Insights will appear after you have activity in this date range.</p>}
  </Panel>
}

export function AnalyticsOverview() {
  const scope = useReportScope()
  const data = useWorkspaceQuery(api.analytics.queries.overview, scope)
  return <div className="grid min-w-0 gap-5">
    <h2 className="sr-only">Analytics overview</h2>
    {data ? <>
      <StatGrid label="Overview metrics">
        {tiles.map(tile => <StatCard key={tile.title} label={tile.title} icon={tile.icon} tint={tile.tint}
          value={display(tile.value(data.current.totals), tile.format)}
          comparison={data.previous && <>Previous {display(tile.value(data.previous.totals), tile.format)}</>} />)}
      </StatGrid>
      <Trend title="Activity over time" current={data.current.trend} previous={data.previous?.trend ?? null} />
      <Insights current={data.current} previous={data.previous} />
    </> : <>
      {/* The tiles, chart and insights cards with bars where the figures go. */}
      <span role="status" className="sr-only">Loading analytics…</span>
      <StatGrid label="Overview metrics">
        {tiles.map(tile => <StatCard key={tile.title} label={tile.title} icon={tile.icon} tint={tile.tint}
          value={<LineSkeleton bar="w-16" />} comparison={scope.compare && <LineSkeleton bar="w-24" />} />)}
      </StatGrid>
      <TrendSkeleton title="Activity over time" />
      <Panel title="Insights" bodyClassName="py-1 sm:py-1">
        <ul aria-hidden className="divide-y divide-edge text-sm">
          {[0, 1, 2].map(row => <li key={row} className="flex items-center gap-2.5 py-3">
            <span className="size-1.5 shrink-0 rounded-full bg-muted" /><LineSkeleton bar={row === 1 ? "w-80" : "w-64"} />
          </li>)}
        </ul>
      </Panel>
    </>}
  </div>
}
