"use client"

import { ListSkeleton } from "@/components/dashboard/kit/states"

import type { FunctionReturnType } from "convex/server"
import { api } from "../../../../convex/_generated/api"
import { PageHeader, useWorkspaceQuery } from "@/components/dashboard/kit"
import { useReportScope } from "./filters"
import { card, number, percentage, rate, Trend } from "./charts"

type Report = FunctionReturnType<typeof api.analytics.queries.overview>["current"]
type Totals = Report["totals"]
type Format = "count" | "rate" | "duration"

const tiles: { title: string; format: Format; value: (totals: Totals) => number | null }[] = [
  { title: "Messages sent", format: "count", value: t => t.sent },
  { title: "Delivery rate", format: "rate", value: t => rate(t.delivered, t.sent) },
  { title: "Reply rate", format: "rate", value: t => rate(t.replies, t.delivered) },
  { title: "Conversion rate", format: "rate", value: t => rate(t.conversions, t.delivered) },
  { title: "Average first response", format: "duration", value: t => t.responses ? t.responseTimeMs / t.responses : null },
  { title: "New leads", format: "count", value: t => t.leads },
  { title: "Reactivated customers", format: "count", value: t => t.reactivated },
  { title: "Bookings or quotes", format: "count", value: t => t.bookings },
  { title: "Opt-out rate", format: "rate", value: t => rate(t.optOuts, t.delivered) },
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
  return <section className={card}>
    <h2 className="mb-3 font-semibold">Insights</h2>
    {insights.length ? <ul className="grid gap-2 text-sm">{insights.map(text => <li className="rounded-md bg-muted/40 p-3" key={text}>{text}</li>)}</ul>
      : <p className="text-sm text-muted-foreground">Insights will appear after you have activity in this date range.</p>}
  </section>
}

export function AnalyticsOverview() {
  const scope = useReportScope()
  const data = useWorkspaceQuery(api.analytics.queries.overview, scope)
  return <div className="space-y-4">
    <PageHeader title="Analytics overview" />
    {data ? <>
      <section aria-label="Overview metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {tiles.map(tile => <article className={card} key={tile.title}>
          <h2 className="text-sm text-muted-foreground">{tile.title}</h2>
          <p className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl">{display(tile.value(data.current.totals), tile.format)}</p>
          {data.previous && <p className="mt-1 text-xs text-muted-foreground">Previous {display(tile.value(data.previous.totals), tile.format)}</p>}
        </article>)}
      </section>
      <Trend title="Activity over time" current={data.current.trend} previous={data.previous?.trend ?? null} />
      <Insights current={data.current} previous={data.previous} />
    </> : <ListSkeleton label="Loading analytics…" />}
  </div>
}
