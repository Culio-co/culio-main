"use client"

import { ListSkeleton } from "@/components/dashboard/kit/states"

import Link from "next/link"
import { useConvex } from "convex/react"
import Papa from "papaparse"
import { useState } from "react"
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import type { Metric, Report, Table } from "../../../../convex/analytics/reportData"
import { analyticsSections, type AnalyticsSection } from "../../../../convex/analytics/sections"
import { ChartCard, FeatureGate, Panel, selectClassName, StatCard, StatGrid, type StatTint, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { useMediaQuery } from "@/components/dashboard/kit/use-media-query"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { IconDownload } from "@tabler/icons-react"
import { dailyTable, DailyValues, NoData, number, percentage, ReportHeading } from "./charts"
import { useReportScope } from "./filters"

const seriesColors = {
  current: { label: "Selected period", color: "var(--primary)" },
  previous: { label: "Previous period", color: "var(--muted-foreground)" },
}
const compactNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })
const shortDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" })
const displayDay = (day: string) => shortDate.format(new Date(day + "T00:00:00Z"))

function displayMetric(metric: Metric) {
  const { value } = metric
  if (value === null) return "—"
  if (metric.format === "money") return new Intl.NumberFormat(undefined, { style: "currency", currency: metric.currency ?? "USD" }).format(value / 100)
  if (metric.format === "percent") return percentage(value)
  if (metric.format === "duration") {
    const minutes = Math.round(value / 60_000)
    return minutes < 1 ? Math.round(value / 1000) + "s" : minutes < 60 ? minutes + "m" : Math.floor(minutes / 60) + "h " + minutes % 60 + "m"
  }
  return number(value)
}

const tints: StatTint[] = ["orange", "indigo", "sky", "green", "slate", "red"]

function MetricCards({ metrics, prior }: { metrics: Metric[]; prior?: Metric[] }) {
  return <StatGrid label="Report metrics">
    {metrics.map((metric, index) => {
      const previous = prior?.find(row => row.label === metric.label)
      return <StatCard key={metric.label} label={metric.label} tint={tints[index % tints.length]} value={displayMetric(metric)}
        comparison={previous && <>Previous {displayMetric(previous)}</>} />
    })}
  </StatGrid>
}

function ReportChart({ chart, previous, snapshots = false }: { chart: Report["trend"]; previous?: Report["trend"]; snapshots?: boolean }) {
  const wideChart = useMediaQuery("(min-width: 768px)")
  const rows = chart.points.map((point, index) => ({
    day: point.day, current: point.value, previous: previous?.points[index]?.value, priorDay: previous?.points[index]?.day,
  }))
  const show = rows.some(row => snapshots ? row.current !== null || row.previous != null : row.current || row.previous)
  return <ChartCard title={chart.label}>
    {show ? <>
      <ChartContainer config={seriesColors} className="aspect-auto h-44 min-w-0 md:h-52" aria-label={chart.label}>
        <LineChart data={rows} accessibilityLayer margin={{ left: 0, right: 16 }}>
          <CartesianGrid vertical={false} /><XAxis dataKey="day" tickFormatter={displayDay} minTickGap={wideChart ? 30 : 42} /><YAxis allowDecimals={false} width={wideChart ? 50 : 36} tickCount={wideChart ? 5 : 4} />
          <ChartTooltip labelFormatter={value => displayDay(String(value))} content={<ChartTooltipContent />} />
          <Line dataKey="current" stroke="var(--color-current)" strokeWidth={2} dot={(wideChart && snapshots) || rows.length === 1} connectNulls={snapshots} isAnimationActive={false} />
          {wideChart && previous && <Line dataKey="previous" stroke="var(--color-previous)" strokeDasharray="4 4" dot={(wideChart && snapshots) || rows.length === 1} connectNulls={snapshots} isAnimationActive={false} />}
        </LineChart>
      </ChartContainer>
      <DailyValues>
        <table className={dailyTable}>
          <thead><tr><th>Day</th><th>Selected</th>{previous && <th>Previous</th>}</tr></thead>
          <tbody>{rows.map(row => <tr key={row.day}><td>{row.day}</td><td>{row.current ?? "—"}</td>
            {previous && <td>{row.previous ?? "—"} · {row.priorDay}</td>}</tr>)}</tbody>
        </table>
      </DailyValues>
    </> : <NoData>{snapshots ? "No recount snapshots in this range." : "No activity in this range."}</NoData>}
  </ChartCard>
}

function ReportTable({ table, children }: { table: Table; children?: React.ReactNode }) {
  return <Panel title={table.title} bodyClassName="gap-0 overflow-hidden p-0 sm:p-0">
    {table.rows.length ? <div className="overflow-x-auto">
      <table role="table" data-responsive-table className="w-full whitespace-nowrap text-left text-sm">
        <thead role="rowgroup" className="bg-muted/45 text-xs text-muted-foreground"><tr role="row">{table.columns.map(column => <th key={column} role="columnheader" scope="col" className="h-10 px-3 font-medium first:pl-4 last:pr-4">{column}</th>)}</tr></thead>
        <tbody role="rowgroup">{table.rows.map(row => <tr key={row.key} role="row" className="transition-colors hover:bg-muted/35">
          {row.cells.map((cell, index) => {
            const formatted = typeof cell === "number" ? compactNumber.format(cell) : cell ?? "—"
            return index === 0
              ? <th role="rowheader" data-card-title className="border-t border-edge px-3 py-3 pl-4 font-medium" scope="row" key={index}>
                {row.href ? <Link href={row.href} className="underline-offset-4 hover:underline">{formatted}</Link> : formatted}
              </th>
              : <td role="cell" data-label={table.columns[index]} className="border-t border-edge px-3 py-3 tabular-nums last:pr-4" key={index}>{formatted}</td>
          })}
        </tr>)}</tbody>
      </table>
    </div> : <div className="p-4"><NoData>No matching data.</NoData></div>}
    {children && <div className="border-t border-edge px-4 py-3 empty:hidden">{children}</div>}
  </Panel>
}

export function AnalyticsSectionReport({ section }: { section: AnalyticsSection }) {
  const { entitlements, businessId } = useWorkspace()
  const info = analyticsSections[section]
  return entitlements.features[info.feature] ? <ReportContent key={businessId + section} section={section} title={info.title} /> :
    <div className="grid min-w-0 gap-5">
      <ReportHeading title={info.title} description="This report is available on a higher plan."
        actions={<FeatureGate feature={info.feature} label={info.title}>{null}</FeatureGate>} />
      <div className="pointer-events-none grid gap-3 select-none blur-[3px]" aria-hidden="true">
        <MetricCards metrics={[{ label: "Selected period", value: null }, { label: "Previous period", value: null }]} />
        <div className="h-28 rounded-[1.125rem] border bg-muted/65" />
      </div>
    </div>
}

const conversionColumns = ["Contact", "Recorded at", "Type", "Value", "Currency", "Source"]

function ReportContent({ section, title }: { section: AnalyticsSection; title: string }) {
  const scope = useReportScope()
  const { businessId, business } = useWorkspace()
  const client = useConvex()
  const run = useRunAction()
  const [exporting, setExporting] = useState(false)
  const [selected, setSelected] = useState("")
  const data = useWorkspaceQuery(api.analytics.reports.report, { ...scope, section })
  const conversions = useWorkspacePaginatedQuery(api.analytics.reports.conversions, section === "revenue" ? scope : "skip", 25)
  const detailOptions = section === "automations" || section === "segments" ? data?.current.tables[0]?.rows ?? [] : []
  const detail = detailOptions.some(row => row.key === selected) ? selected : detailOptions[0]?.key
  const steps = useWorkspaceQuery(api.analytics.reports.stepBreakdown, section === "automations" && detail
    ? { ...scope, automationId: detail as Id<"automations"> } : "skip")
  const snapshots = useWorkspaceQuery(api.analytics.reports.segmentSize, section === "segments" && detail
    ? { ...scope, segmentId: detail as Id<"segments"> } : "skip")
  const date = new Intl.DateTimeFormat(undefined, { timeZone: business.timezone, dateStyle: "medium", timeStyle: "short" })
  type Conversion = (typeof conversions.results)[number]
  const conversionCells = (row: Conversion) => [
    row.contact, date.format(row.at), row.type, row.valueMinor === null ? null : row.valueMinor / 100, row.currency, row.source,
  ]

  async function exportCsv() {
    if (!data) return
    setExporting(true)
    try {
      await run(async () => {
        const rows: (string | number | null)[][] = [
          [analyticsSections[section].title], ["From", scope.fromDay, "Through", scope.toDay, "Time zone", business.timezone],
          ["Channel", scope.channel ?? "All", "Branch ID", scope.branchId ?? "All"], [],
          ["Metric", "Selected period", "Previous period"],
          ...data.current.metrics.map(metric => {
            const prior = data.previous?.metrics.find(row => row.label === metric.label)
            return [metric.label, displayMetric(metric), prior ? displayMetric(prior) : null]
          }),
        ]
        const tables = [...data.current.tables, ...(steps ? [steps] : [])]
        for (const table of tables) rows.push([], [table.title], table.columns, ...table.rows.map(row => row.cells))
        for (const [chart, prior] of [
          [data.current.trend, data.previous?.trend], [snapshots?.current, snapshots?.previous],
        ] as const) {
          if (!chart?.points.length) continue
          rows.push([], [chart.label], ["Day", "Value", "Previous day", "Previous value"],
            ...chart.points.map((row, index) => [row.day, row.value, prior?.points[index]?.day ?? null, prior?.points[index]?.value ?? null]))
        }
        if (data.current.notes.length) rows.push([], ["Report notes"], ...data.current.notes.map(note => [note]))
        if (section === "revenue") {
          rows.push([], ["Recorded conversions"], conversionColumns)
          let cursor: string | null = null
          for (;;) {
            const page: { page: Conversion[]; isDone: boolean; continueCursor: string } = await client.query(
              api.analytics.reports.conversions, { ...scope, businessId, paginationOpts: { cursor, numItems: 50 } },
            )
            rows.push(...page.page.map(conversionCells))
            if (page.isDone) break
            cursor = page.continueCursor
          }
        }
        const csv = Papa.unparse(rows, { escapeFormulae: true })
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
        const link = document.createElement("a")
        link.href = url
        link.download = section + "-" + scope.fromDay + "-" + scope.toDay + ".csv"
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      })
    } finally { setExporting(false) }
  }

  const heading = <ReportHeading title={title}
    actions={data && <Button size="sm" variant="outline" loading={exporting} loadingText="Exporting…" onClick={exportCsv}><IconDownload aria-hidden />Export CSV</Button>} />
  if (!data) return <div className="grid min-w-0 gap-5">{heading}<ListSkeleton label="Loading report…" /></div>
  const credits = section === "costs" && scope.channel !== "whatsapp" ? data.current.tables[0] : null
  const creditChart = credits ? {
    label: "SMS credits used by day",
    points: credits.rows.map(row => ({ day: row.key, value: Number(row.cells[1]) })),
  } : null
  const conversionTable = {
    title: "Recorded conversions", columns: conversionColumns, rows: conversions.results.map(row => ({
      key: row.id, cells: conversionCells(row), href: row.contactId ? "/dashboard/contacts/" + row.contactId : undefined,
    })),
  }
  return <div className="grid min-w-0 gap-5">
    {heading}
    <MetricCards metrics={data.current.metrics} prior={data.previous?.metrics} />
    {data.current.trend.points.length > 0 && <ReportChart chart={data.current.trend} previous={data.previous?.trend} />}
    {creditChart && <ReportChart chart={creditChart} />}
    <div className="grid min-w-0 gap-3 xl:grid-cols-2">{data.current.tables.map(table => <ReportTable key={table.title} table={table} />)}</div>
    {detailOptions.length > 0 && <div className="grid min-w-0 gap-3">
      <label className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {section === "automations" ? "Automation for step breakdown" : "Segment for size history"}
        <select className={selectClassName} value={detail} onChange={event => setSelected(event.target.value)}>
          {detailOptions.map(row => <option key={row.key} value={row.key}>{row.cells[0]}</option>)}
        </select>
      </label>
      {steps && <ReportTable table={steps} />}
      {snapshots && <ReportChart chart={snapshots.current} previous={snapshots.previous ?? undefined} snapshots />}
    </div>}
    {section === "revenue" && <ReportTable table={conversionTable}>
      {conversions.status === "LoadingFirstPage" && <ListSkeleton bare label="Loading conversions…" className="p-4" />}
      {(conversions.status === "CanLoadMore" || conversions.status === "LoadingMore") &&
        <Button size="sm" variant="outline" loading={conversions.status === "LoadingMore"} loadingText="Loading…" onClick={() => conversions.loadMore(25)}>Load more conversions</Button>}
    </ReportTable>}
    {data.current.notes.length > 0 && <div className="grid gap-1 px-1">
      {data.current.notes.map(note => <p className="text-xs text-muted-foreground" key={note}>{note}</p>)}
    </div>}
  </div>
}
