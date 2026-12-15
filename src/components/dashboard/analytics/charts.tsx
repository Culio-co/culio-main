"use client"

import { IconChevronDown } from "@tabler/icons-react"
import { useState, type ReactNode } from "react"
import { ChartCard, LineSkeleton, loadingFormClassName, Panel, selectClassName } from "@/components/dashboard/kit"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { useMediaQuery } from "@/components/dashboard/kit/use-media-query"

type Point = { day: string; sent: number; delivered: number; replies: number; conversions: number }
const metrics = { sent: "Sent", delivered: "Delivered", replies: "Replies", conversions: "Conversions" } as const
type Metric = keyof typeof metrics
const format = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" })

function dayLabel(day: string) {
  return format.format(new Date(day + "T00:00:00Z"))
}

export const card = "min-w-0 rounded-xl border border-edge bg-card p-4 md:p-5"
export const number = (value: number) => value.toLocaleString()
export function rate(count: number, denominator: number) {
  return denominator ? count * 100 / denominator : null
}
export function percentage(value: number | null) {
  return value === null ? "—" : value.toLocaleString(undefined, { maximumFractionDigits: 1 }) + "%"
}

/** The heading row of a report: section title on the left, report actions on the right. */
export function ReportHeading({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-3">
    <div className="min-w-0">
      <h2 className="text-base leading-tight font-medium tracking-tight">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
}

/** A muted in-card placeholder for charts and lists with nothing to show yet. */
export function NoData({ children }: { children: ReactNode }) {
  return <p className="grid min-h-32 place-items-center rounded-lg border border-dashed border-edge bg-muted/25 px-4 text-center text-sm text-muted-foreground">{children}</p>
}

/** "Daily values" disclosure under a chart, styled as a subtle muted toggle. */
export function DailyValues({ children }: { children: ReactNode }) {
  return <details className="group text-sm">
    <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-md text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
      <IconChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />Daily values
    </summary>
    <div className="mt-2 max-h-56 overflow-auto rounded-lg border border-edge">{children}</div>
  </details>
}
export const dailyTable = "w-full text-left text-xs [&_td]:border-t [&_td]:border-edge [&_td]:px-3 [&_td]:py-1.5 [&_td]:tabular-nums [&_th]:px-3 [&_th]:py-2 [&_th]:font-medium [&_thead]:sticky [&_thead]:top-0 [&_thead]:bg-muted [&_thead]:text-muted-foreground"

/** The plot area and "Daily values" toggle of a loaded chart, as bars. `tall` matches `Trend`'s taller plot. */
export function ChartBodySkeleton({ tall = false }: { tall?: boolean }) {
  return <>
    <Skeleton aria-hidden className={cn("h-44 w-full rounded-lg", tall ? "md:h-56" : "md:h-52")} />
    <LineSkeleton className="text-sm" bar="w-24" />
  </>
}

/** `Trend` while its points load: the same card and metric picker, with a bar for the plot. */
export function TrendSkeleton({ title }: { title: string }) {
  return <Panel title={title} actions={
    <label className={cn("flex items-center gap-2 text-sm text-muted-foreground", loadingFormClassName)} inert>
      <span className="sr-only sm:not-sr-only">Metric</span>
      <select aria-label="Metric" className={selectClassName}><option>{metrics.sent}</option></select>
    </label>
  }>
    <span role="status" className="sr-only">Loading {title.toLowerCase()}…</span>
    <ChartBodySkeleton tall />
  </Panel>
}

export function Trend({ title, current, previous }: { title: string; current: Point[]; previous: Point[] | null }) {
  const [metric, setMetric] = useState<Metric>("sent")
  const wideChart = useMediaQuery("(min-width: 768px)")
  const chart = current.map((point, i) => ({
    day: point.day, priorDay: previous?.[i]?.day, current: point[metric], previous: previous?.[i]?.[metric],
  }))
  const config = { current: { label: "Selected period", color: "var(--primary)" }, previous: { label: "Previous period", color: "var(--muted-foreground)" } }
  return <Panel title={title} actions={
    <label className="flex items-center gap-2 text-sm text-muted-foreground"><span className="sr-only sm:not-sr-only">Metric</span>
      <select aria-label="Metric" className={selectClassName} value={metric} onChange={event => setMetric(event.target.value as Metric)}>
        {Object.entries(metrics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
  }>
    {chart.some(row => row.current || row.previous) ? <>
      <ChartContainer config={config} className="aspect-auto h-44 w-full min-w-0 md:h-56" aria-label={metrics[metric] + " by day"}>
        <LineChart data={chart} accessibilityLayer margin={{ left: 0, right: 12 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="day" tickFormatter={dayLabel} minTickGap={wideChart ? 30 : 42} />
          <YAxis allowDecimals={false} width={wideChart ? 42 : 32} tickCount={wideChart ? 5 : 4} />
          <ChartTooltip labelFormatter={label => dayLabel(String(label))} content={<ChartTooltipContent />} />
          <Line dataKey="current" type="linear" stroke="var(--color-current)" strokeWidth={2} dot={chart.length === 1} isAnimationActive={false} />
          {wideChart && previous && <Line dataKey="previous" type="linear" stroke="var(--color-previous)" strokeDasharray="4 4" dot={chart.length === 1} isAnimationActive={false} />}
        </LineChart>
      </ChartContainer>
      {previous && <p className="hidden text-xs text-muted-foreground md:block">Dashed line is the previous period, aligned by day number.</p>}
      <DailyValues>
        <table className={dailyTable}>
          <thead><tr><th>Day</th><th>Selected</th>{previous && <th>Previous</th>}</tr></thead>
          <tbody>{chart.map(point => <tr key={point.day}><td>{point.day}</td>
            <td>{number(point.current)}</td>
            {previous && <td>{number(point.previous ?? 0)} · {point.priorDay}</td>}</tr>)}</tbody>
        </table>
      </DailyValues>
    </> : <NoData>No {metrics[metric].toLowerCase()} activity in this range.</NoData>}
  </Panel>
}

/** `Bars` while its rows load: the real card title over placeholder label and bar pairs. */
export function BarsSkeleton({ title }: { title: string }) {
  return <ChartCard title={title}>
    <ol aria-hidden className="grid gap-3 text-sm">
      {["w-32", "w-24", "w-28"].map((label, row) => <li key={row} className="space-y-1.5">
        <div className="flex justify-between gap-2"><LineSkeleton bar={label} /><LineSkeleton bar="w-8" /></div>
        <Skeleton className={cn("h-2 rounded-full", row === 0 ? "w-full" : row === 1 ? "w-2/3" : "w-2/5")} />
      </li>)}
    </ol>
  </ChartCard>
}

export function Bars({ title, rows }: { title: string; rows: { key: string; label: string; value: number | null; display: string }[] }) {
  const max = Math.max(1, ...rows.map(row => row.value ?? 0))
  return <ChartCard title={title}>
    {rows.length ? <ol className="grid gap-3 text-sm">
      {rows.map(row => <li key={row.key} className="space-y-1.5">
        <div className="flex justify-between gap-2"><span className="break-words">{row.label}</span><span className="font-medium tabular-nums">{row.display}</span></div>
        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-primary/10">
          <div className="h-full rounded-full bg-primary" style={{ width: ((row.value ?? 0) * 100 / max) + "%" }} />
        </div>
      </li>)}
    </ol> : <NoData>No matching campaign activity.</NoData>}
  </ChartCard>
}
