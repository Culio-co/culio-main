"use client"

import Link from "next/link"
import { useConvex } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import Papa from "papaparse"
import { useState } from "react"
import { api } from "../../../../convex/_generated/api"
import { LineSkeleton, Panel, selectClassName, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { IconDownload } from "@tabler/icons-react"
import { Bars, BarsSkeleton, NoData, number, percentage, rate, ReportHeading, Trend, TrendSkeleton } from "./charts"
import { useReportScope } from "./filters"

type Row = FunctionReturnType<typeof api.analytics.queries.campaignReport>["page"][number]
type Column = { label: string; value: (row: Row) => string | number | null; format?: (value: number) => string }
const currency = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" })
const money = (amount: number) => currency.format(amount / 100)
const dividedCost = (cost: number | null, count: number) => cost !== null && count ? cost / count : null
const columns: Column[] = [
  { label: "Campaign", value: row => row.name },
  { label: "Audience", value: row => row.audience },
  { label: "Sent", value: row => row.sent },
  { label: "Delivered", value: row => row.delivered },
  { label: "Replies", value: row => row.replies },
  { label: "Conversions", value: row => row.conversions },
  { label: "Cost", value: row => row.costMinor, format: money },
  { label: "Cost per reply", value: row => dividedCost(row.costMinor, row.replies), format: money },
  { label: "Cost per conversion", value: row => dividedCost(row.costMinor, row.conversions), format: money },
]
const goals: Record<Row["goal"], string> = {
  promo: "Promotion", winback: "Win back customers", appointment_reminder: "Appointment reminder",
  enquiry_follow_up: "Enquiry follow-up", review_request: "Review request", referral_request: "Referral request", event_invite: "Event invitation", announcement: "Announcement",
}

function compare(a: ReturnType<Column["value"]>, b: ReturnType<Column["value"]>, ascending: boolean) {
  if (a === null) return b === null ? 0 : 1
  if (b === null) return -1
  const order = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b))
  return ascending ? order : -order
}

function rank<T extends { value: number | null }>(rows: T[]) {
  return rows.sort((a, b) => (b.value ?? -1) - (a.value ?? -1)).slice(0, 8)
}

function grouped(rows: Row[], family: "segment" | "goal") {
  const groups = new Map<string, { key: string; label: string; delivered: number; numerator: number }>()
  for (const row of rows) {
    const key = family === "goal" ? row.goal : row.segmentId
    if (!key) continue
    const stats = groups.get(key) ?? { key, label: family === "goal" ? goals[row.goal] : row.segmentName ?? "Segment", delivered: 0, numerator: 0 }
    stats.delivered += row.delivered
    stats.numerator += family === "goal" ? row.conversions : row.replies
    groups.set(key, stats)
  }
  return rank([...groups.values()].map(group => {
    const value = rate(group.numerator, group.delivered)
    return { ...group, value, display: percentage(value) }
  }))
}

const breakdownTitles = ["Campaign comparison by replies", "Reply rate by segment", "Conversion rate by campaign type", "Opt-out rate by campaign"]

function Breakdowns({ rows, more }: { rows: Row[]; more: boolean }) {
  const replies = rank(rows.map(row => ({ key: row.id, label: row.name, value: row.replies, display: number(row.replies) })))
  const optOuts = rank(rows.map(row => {
    const value = rate(row.optOuts, row.delivered)
    return { key: row.id, label: row.name, value, display: percentage(value) }
  }))
  return <section aria-label="Campaign breakdowns" className="grid gap-2">
    {more && <p className="px-1 text-xs text-muted-foreground">Breakdowns use the campaigns loaded in the table. Load more campaigns to include them.</p>}
    <div className="grid gap-3 md:grid-cols-2">
      <Bars title={breakdownTitles[0]} rows={replies} />
      <Bars title={breakdownTitles[1]} rows={grouped(rows, "segment")} />
      <Bars title={breakdownTitles[2]} rows={grouped(rows, "goal")} />
      <Bars title={breakdownTitles[3]} rows={optOuts} />
    </div>
  </section>
}

export function CampaignPerformance() {
  const scope = useReportScope()
  const { businessId, can, entitlements } = useWorkspace()
  const trend = useWorkspaceQuery(api.analytics.queries.campaigns, scope)
  const report = useWorkspacePaginatedQuery(api.analytics.queries.campaignReport, scope, 8)
  const [sort, setSort] = useState({ column: 4, ascending: false })
  const [exporting, setExporting] = useState(false)
  const client = useConvex()
  const run = useRunAction()
  const sorted = [...report.results].sort((a, b) => compare(columns[sort.column].value(a), columns[sort.column].value(b), sort.ascending))
  const more = report.status === "CanLoadMore" || report.status === "LoadingMore"

  async function exportCsv() {
    setExporting(true)
    try {
      await run(async () => {
        const rows: Row[] = []
        let cursor: string | null = null
        for (;;) {
          const chunk: FunctionReturnType<typeof api.analytics.queries.campaignExport> = await client.query(
            api.analytics.queries.campaignExport, { ...scope, businessId, paginationOpts: { numItems: 8, cursor } },
          )
          rows.push(...chunk.page)
          if (chunk.isDone) break
          cursor = chunk.continueCursor
        }
        rows.sort((a, b) => compare(columns[sort.column].value(a), columns[sort.column].value(b), sort.ascending))
        const csv = Papa.unparse([
          columns.map(column => column.format ? column.label + " (USD)" : column.label),
          ...rows.map(row => columns.map(column => {
            const value = column.value(row)
            return typeof value === "number" && column.format ? (value / 100).toFixed(2) : value
          })),
        ], { escapeFormulae: true })
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
        const a = document.createElement("a")
        a.href = url
        a.download = `campaign-performance-${scope.fromDay}-${scope.toDay}.csv`
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      })
    } finally { setExporting(false) }
  }

  function sortBy(index: number) {
    setSort({ column: index, ascending: sort.column === index ? !sort.ascending : index === 0 })
  }

  return <div className="grid min-w-0 gap-5">
    <ReportHeading title="Campaign performance"
      description={scope.channel && "Older activity can appear in the all-channels report if a campaign channel breakdown was unavailable at the time."} />
    {trend ? <Trend title="Campaign performance over time" current={trend.current} previous={trend.previous} />
      : <TrendSkeleton title="Campaign performance over time" />}
    <Panel title="Campaigns" bodyClassName="gap-0 overflow-hidden p-0 sm:p-0"
      actions={entitlements.features.advanced_analytics && <Button size="sm" variant="outline" loading={exporting} loadingText="Exporting…" onClick={exportCsv}><IconDownload aria-hidden />Export CSV</Button>}>
      {report.status === "LoadingFirstPage" ? <div role="status" className="min-w-0 overflow-x-auto">
        <span className="sr-only">Loading campaigns…</span>
        <table aria-hidden data-responsive-table className="w-full whitespace-nowrap text-left text-sm">
          <thead className="bg-muted/45 text-xs text-muted-foreground"><tr>
            {columns.map(column => <th key={column.label} scope="col" className="h-10 px-3 font-medium first:pl-4 last:pr-4">{column.label}</th>)}
          </tr></thead>
          <tbody>{[0, 1, 2].map(row => <tr key={row}>
            {columns.map((column, index) => <td key={column.label} data-card-title={index === 0 ? "" : undefined} data-label={index ? column.label : undefined}
              className={cn("border-t border-edge px-3 py-3 first:pl-4 last:pr-4", index === 0 && "font-medium")}>
              <LineSkeleton bar={index === 0 ? (row % 2 ? "w-24" : "w-32") : "w-10"} />
            </td>)}
          </tr>)}</tbody>
        </table>
      </div>
        : !sorted.length ? <div className="p-4"><NoData>{more ? "No matching campaigns on this page." : "No matching campaign activity in this range."}</NoData></div>
        : <div className="min-w-0 overflow-x-auto">
          <div className="flex flex-wrap items-center gap-2 p-3 text-sm md:hidden">
            <label className="flex min-w-0 items-center gap-2 text-muted-foreground">Sort by
              <select className={selectClassName} value={sort.column}
                onChange={event => sortBy(Number(event.target.value))}>
                {columns.map((column, index) => <option key={column.label} value={index}>{column.label}</option>)}
              </select>
            </label>
            <Button size="sm" variant="outline" onClick={() => sortBy(sort.column)}>{sort.ascending ? "Ascending" : "Descending"}</Button>
          </div>
          <table role="table" data-responsive-table className="w-full whitespace-nowrap text-left text-sm">
            <thead role="rowgroup" className="bg-muted/45 text-xs text-muted-foreground"><tr role="row">{columns.map((column, index) => <th key={column.label} role="columnheader" scope="col"
              className="h-10 px-3 font-medium first:pl-4 last:pr-4"
              aria-sort={sort.column === index ? sort.ascending ? "ascending" : "descending" : undefined}>
              <span className="md:hidden">{column.label}</span>
              <button type="button" className="hidden items-center gap-1 rounded-md text-left font-medium hover:text-foreground md:inline-flex"
                onClick={() => sortBy(index)}>
                {column.label}{sort.column === index && <span aria-hidden className="text-foreground"> {sort.ascending ? "↑" : "↓"}</span>}
              </button>
            </th>)}</tr></thead>
            <tbody role="rowgroup">{sorted.map(row => <tr key={row.id} role="row" className="transition-colors hover:bg-muted/35">
              <th role="rowheader" data-card-title scope="row" className="border-t border-edge px-3 py-3 pl-4 font-medium">{can("campaigns.manage")
                ? <Link className="underline-offset-4 hover:underline" href={`/dashboard/campaigns/${row.id}`}>{row.name}</Link> : row.name}</th>
              {columns.slice(1).map(column => {
                const value = column.value(row)
                return <td role="cell" data-label={column.label} className="border-t border-edge px-3 py-3 tabular-nums last:pr-4" key={column.label}>{typeof value === "number" ? (column.format ?? number)(value) : value ?? "—"}</td>
              })}
            </tr>)}</tbody>
          </table>
        </div>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-edge bg-muted/25 px-4 py-3">
        <p className="text-xs text-muted-foreground">Cost shows recorded WhatsApp cost estimates in USD. Audience is the full campaign audience.</p>
        {more && <Button size="sm" variant="outline" loading={report.status === "LoadingMore"} loadingText="Loading…" onClick={() => report.loadMore(8)}>Load more campaigns</Button>}
      </div>
    </Panel>
    {report.status === "LoadingFirstPage"
      ? <div className="grid gap-3 md:grid-cols-2">{breakdownTitles.map(title => <BarsSkeleton key={title} title={title} />)}</div>
      : <Breakdowns rows={sorted} more={more} />}
  </div>
}
