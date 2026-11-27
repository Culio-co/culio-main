"use client"

import { useState } from "react"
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

export const card = "min-w-0 rounded-xl border bg-card p-4 md:p-5"
export const number = (value: number) => value.toLocaleString()
export function rate(count: number, denominator: number) {
  return denominator ? count * 100 / denominator : null
}
export function percentage(value: number | null) {
  return value === null ? "—" : value.toLocaleString(undefined, { maximumFractionDigits: 1 }) + "%"
}

export function Trend({ title, current, previous }: { title: string; current: Point[]; previous: Point[] | null }) {
  const [metric, setMetric] = useState<Metric>("sent")
  const wideChart = useMediaQuery("(min-width: 768px)")
  const chart = current.map((point, i) => ({
    day: point.day, priorDay: previous?.[i]?.day, current: point[metric], previous: previous?.[i]?.[metric],
  }))
  const config = { current: { label: "Selected period", color: "var(--primary)" }, previous: { label: "Previous period", color: "var(--muted-foreground)" } }
  return <section className={card}>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-semibold">{title}</h2>
      <label className="flex items-center gap-2 text-sm">Metric
        <select aria-label="Metric" className="rounded-md border bg-background px-2 py-1" value={metric} onChange={event => setMetric(event.target.value as Metric)}>
          {Object.entries(metrics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
    </div>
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
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer">Daily values</summary>
        <div className="mt-2 max-h-56 overflow-auto">
          <table className="w-full text-left">
            <thead><tr><th className="p-1">Day</th><th className="p-1">Selected</th>{previous && <th className="p-1">Previous</th>}</tr></thead>
            <tbody>{chart.map(point => <tr key={point.day} className="border-t"><td className="p-1">{point.day}</td>
              <td className="p-1">{number(point.current)}</td>
              {previous && <td className="p-1">{number(point.previous ?? 0)} · {point.priorDay}</td>}</tr>)}</tbody>
          </table>
        </div>
      </details>
    </> : <p className="text-sm text-muted-foreground">No {metrics[metric].toLowerCase()} activity in this range.</p>}
  </section>
}

export function Bars({ title, rows }: { title: string; rows: { key: string; label: string; value: number | null; display: string }[] }) {
  const max = Math.max(1, ...rows.map(row => row.value ?? 0))
  return <section className={card}>
    <h2 className="mb-3 font-semibold">{title}</h2>
    {rows.length ? <ol className="grid gap-3 text-sm">
      {rows.map(row => <li key={row.key} className="space-y-1">
        <div className="flex justify-between gap-2"><span className="break-words">{row.label}</span><span className="tabular-nums">{row.display}</span></div>
        <div aria-hidden className="h-2 overflow-hidden rounded bg-muted">
          <div className="h-full rounded bg-primary" style={{ width: ((row.value ?? 0) * 100 / max) + "%" }} />
        </div>
      </li>)}
    </ol> : <p className="text-sm text-muted-foreground">No matching campaign activity.</p>}
  </section>
}
