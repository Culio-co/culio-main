"use client"

import { cn } from "@/lib/utils"
import { IconCalendar } from "@tabler/icons-react"
import { Checkbox } from "@/components/ui/checkbox"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { createContext, useContext, useState, type FormEvent, type ReactNode } from "react"
import { api } from "../../../../convex/_generated/api"
import { analyticsSections } from "../../../../convex/analytics/sections"
import type { Id } from "../../../../convex/_generated/dataModel"
import { addDays, dayKey, diffDays, isDayKey } from "../../../../convex/lib/time"
import { PageBody, PageHeader, selectClassName, tabClassName, tabListClassName, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type Range = { fromDay: string; toDay: string }
type Scope = Range & { branchId?: Id<"branches">; channel?: "sms" | "whatsapp"; compare: boolean }
const ReportContext = createContext<Scope | null>(null)
const control = selectClassName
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
    <PageBody>
      <PageHeader title="Analytics" description="Your messages, customers, and results at a glance." />
      <nav aria-label="Analytics reports" className={tabListClassName}>
        {links.map(([href, label]) =>
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className={tabClassName}>{label}</Link>,
        )}
      </nav>
      {supported && <div role="group" aria-label="Report filters" className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-0">
            <span className="sr-only">Date range</span>
            <IconCalendar aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <select aria-label="Date range" className={cn(control, "pl-8")} value={period} onChange={event => { setPeriod(event.target.value); setError("") }}>
              <option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="custom">Custom dates</option>
            </select>
          </label>
          <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border border-edge bg-card px-2.5 text-sm shadow-xs hover:bg-muted/40 has-data-checked:border-primary/40 has-data-checked:bg-primary/5 dark:bg-input/30">
            <Checkbox size="sm" checked={compare} onCheckedChange={setCompare} />
            <span><span className="text-muted-foreground">Compare to</span> previous period</span>
          </label>
          <p className="px-1 text-xs text-muted-foreground tabular-nums">{range.fromDay} to {range.toDay} · {business.timezone}</p>
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            {(period !== "30" || channel || branch || compare) &&
              <Button type="button" size="sm" variant="ghost" onClick={clearFilters}>Clear filters</Button>}
            {!!options?.branches.length && <label className="min-w-0">
              <span className="sr-only">Branch</span>
              <select aria-label="Branch" className={control} value={scope.branchId ?? ""} onChange={event => setBranch((event.target.value || undefined) as Scope["branchId"])}>
                <option value="">All branches</option>
                {options.branches.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
              </select>
            </label>}
            <label className="min-w-0">
              <span className="sr-only">Channel</span>
              <select aria-label="Channel" className={control} value={channel ?? ""} onChange={event => setChannel((event.target.value || undefined) as Scope["channel"])}>
                <option value="">All channels</option><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option>
              </select>
            </label>
          </div>
        </div>
        {period === "custom" && <form onSubmit={apply} className="flex flex-wrap items-end gap-2.5 rounded-xl border border-edge bg-card p-3 text-sm">
          <label className="grid min-w-0 gap-1 text-muted-foreground">From<Input type="date" name="from" required max={today} defaultValue={range.fromDay}
            className="h-8 rounded-lg text-foreground" aria-invalid={!!error} aria-describedby={error ? "analytics-date-error" : undefined} /></label>
          <label className="grid min-w-0 gap-1 text-muted-foreground">Through<Input type="date" name="to" required max={today} defaultValue={range.toDay}
            className="h-8 rounded-lg text-foreground" aria-invalid={!!error} aria-describedby={error ? "analytics-date-error" : undefined} /></label>
          <Button type="submit" size="sm" variant="outline">Apply dates</Button>
          {error && <p role="alert" id="analytics-date-error" className="basis-full text-destructive">{error}</p>}
        </form>}
      </div>}
      {children}
    </PageBody>
  </ReportContext.Provider>
}
