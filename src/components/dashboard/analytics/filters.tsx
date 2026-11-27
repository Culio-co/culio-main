"use client"

import { Checkbox } from "@/components/ui/checkbox"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { createContext, useContext, useState, type FormEvent, type ReactNode } from "react"
import { api } from "../../../../convex/_generated/api"
import { analyticsSections } from "../../../../convex/analytics/sections"
import type { Id } from "../../../../convex/_generated/dataModel"
import { addDays, dayKey, diffDays, isDayKey } from "../../../../convex/lib/time"
import { useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type Range = { fromDay: string; toDay: string }
type Scope = Range & { branchId?: Id<"branches">; channel?: "sms" | "whatsapp"; compare: boolean }
const ReportContext = createContext<Scope | null>(null)
const control = "h-9 rounded-md border bg-background px-2 text-sm"
const root = "/dashboard/analytics"
const links = [[root, "Overview"], [root + "/campaigns", "Campaign performance"],
  ...Object.entries(analyticsSections).map(([section, info]) => [root + "/" + section, info.title])]

export function useReportScope() {
  const scope = useContext(ReportContext)
  if (!scope) throw new Error("Analytics filters are required.")
  return scope
}

export function AnalyticsFrame({ children }: { children: ReactNode }) {
  const { businessId } = useWorkspace()
  return <WorkspaceAnalytics key={businessId}>{children}</WorkspaceAnalytics>
}

function WorkspaceAnalytics({ children }: { children: ReactNode }) {
  const path = usePathname()
  const { now, business, can } = useWorkspace()
  const supported = path === root || path.startsWith(root + "/")
  const options = useWorkspaceQuery(api.analytics.queries.options, supported && can("analytics.view") ? {} : "skip")
  const today = dayKey(now, business.timezone)
  const [period, setPeriod] = useState("30")
  const [custom, setCustom] = useState<Range>()
  const [channel, setChannel] = useState<Scope["channel"]>()
  const [branch, setBranch] = useState<Scope["branchId"]>()
  const [compare, setCompare] = useState(false)
  const [error, setError] = useState("")
  const builtIn = { fromDay: addDays(today, 1 - (period === "custom" ? 30 : Number(period))), toDay: today }
  const range = period === "custom" ? custom ?? builtIn : builtIn
  const scope = { ...range, channel, branchId: options?.branches.some(row => row.id === branch) ? branch : undefined, compare }

  function clearFilters() {
    setPeriod("30")
    setCustom(undefined)
    setChannel(undefined)
    setBranch(undefined)
    setCompare(false)
    setError("")
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const fromDay = String(form.get("from") ?? "")
    const toDay = String(form.get("to") ?? "")
    if (!isDayKey(fromDay) || !isDayKey(toDay) || fromDay > toDay || toDay > today || diffDays(fromDay, toDay) >= 90) {
      setError("Choose up to 90 days ending today or earlier.")
      return
    }
    setCustom({ fromDay, toDay })
    setError("")
  }

  return <ReportContext.Provider value={scope}>
    <div className="mx-auto min-w-0 max-w-screen-2xl space-y-5 p-4 md:p-6">
      <nav aria-label="Analytics reports" className="flex gap-2 overflow-x-auto whitespace-nowrap border-b">
        {links.map(([href, label]) =>
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
            className="border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:font-semibold aria-[current=page]:text-foreground">{label}</Link>,
        )}
      </nav>
      {supported && <div className="space-y-2">
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="grid gap-1">Date range
            <select aria-label="Date range" className={control} value={period} onChange={event => { setPeriod(event.target.value); setError("") }}>
              <option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="custom">Custom dates</option>
            </select>
          </label>
          <label className="grid gap-1">Channel
            <select aria-label="Channel" className={control} value={channel ?? ""} onChange={event => setChannel((event.target.value || undefined) as Scope["channel"])}>
              <option value="">All channels</option><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option>
            </select>
          </label>
          {!!options?.branches.length && <label className="grid gap-1">Branch
            <select aria-label="Branch" className={control} value={scope.branchId ?? ""} onChange={event => setBranch((event.target.value || undefined) as Scope["branchId"])}>
              <option value="">All branches</option>
              {options.branches.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select>
          </label>}
          <label className="flex min-h-9 items-center gap-2">
            <Checkbox checked={compare} onCheckedChange={setCompare} />Compare to previous period
          </label>
          {(period !== "30" || channel || branch || compare) &&
            <Button type="button" size="sm" variant="outline" onClick={clearFilters}>Clear filters</Button>}
        </div>
        {period === "custom" && <form onSubmit={apply} className="flex flex-wrap items-end gap-2 text-sm">
          <label className="grid gap-1">From<Input type="date" name="from" required max={today} defaultValue={range.fromDay}
            aria-invalid={!!error} aria-describedby={error ? "analytics-date-error" : undefined} /></label>
          <label className="grid gap-1">Through<Input type="date" name="to" required max={today} defaultValue={range.toDay}
            aria-invalid={!!error} aria-describedby={error ? "analytics-date-error" : undefined} /></label>
          <Button type="submit" variant="outline">Apply dates</Button>
          {error && <p role="alert" id="analytics-date-error" className="text-destructive">{error}</p>}
        </form>}
        <p className="text-xs text-muted-foreground">{range.fromDay} to {range.toDay} · {business.timezone}</p>
      </div>}
      {children}
    </div>
  </ReportContext.Provider>
}
