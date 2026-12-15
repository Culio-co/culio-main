"use client"

import { Area, AreaChart } from "@/components/charts/area-chart"
import { useChartStable } from "@/components/charts/chart-context"
import { Grid } from "@/components/charts/grid"
import { ChartTooltip } from "@/components/charts/tooltip"
import { XAxis } from "@/components/charts/x-axis"
import { YAxis } from "@/components/charts/y-axis"
import { CardTitleHelp } from "@/components/dashboard/kit/card-title-help"
import { Skeleton } from "@/components/ui/skeleton"
import { LineSkeleton } from "@/components/dashboard/kit/states"
import { cn } from "@/lib/utils"
import { IconTrendingDown, IconTrendingUp } from "@tabler/icons-react"
import type { FunctionReturnType } from "convex/server"
import { curveLinear } from "d3-shape"
import { useReducedMotion } from "motion/react"
import { useId, useMemo } from "react"
import type { api } from "../../../../convex/_generated/api"

type GrossVolume = FunctionReturnType<typeof api.home.queries.grossVolume>

const weekday = new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" })
const shortDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" })
const fullDate = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" })
const percentage = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" })

function EmptyVolumeArea() {
  const { innerWidth, innerHeight } = useChartStable()
  const gradientId = useId()
  const y = innerHeight * 0.4
  return (
    <g>
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" className="[stop-color:var(--primary)] [stop-opacity:0.35]" />
          <stop offset="100%" className="[stop-color:var(--primary)] [stop-opacity:0]" />
        </linearGradient>
      </defs>
      <rect y={y} width={innerWidth} height={innerHeight - y} fill={`url(#${gradientId})`} />
      <line x1={0} x2={innerWidth} y1={y} y2={y} className="stroke-primary stroke-2" />
    </g>
  )
}

export function GrossVolumeChart({ data }: { data?: GrossVolume }) {
  return (
    <section aria-label="Gross Volume" className="flex min-h-104 min-w-0 flex-col gap-2 rounded-[1.125rem] border bg-muted/65 p-1.5 sm:min-h-120 lg:min-h-144">
      <h2 className="px-2 pt-1.5 text-base font-medium tracking-tight">
        <CardTitleHelp description="Total recorded conversion value in your workspace currency for the selected date range.">
          Gross Volume
        </CardTitleHelp>
      </h2>
      <div className="flex min-w-0 flex-1 flex-col rounded-xl border border-edge bg-card p-4 sm:p-5">
        {data ? <VolumePlot data={data} /> : (
          <div role="status" className="flex flex-1 flex-col">
            <span className="sr-only">Loading gross volume…</span>
            <div aria-hidden="true" className="space-y-1">
              <LineSkeleton className="text-3xl leading-tight" bar="w-36" />
              <LineSkeleton className="text-sm" bar="w-44" />
            </div>
            {/* The plot's margins and five grid rows, with the area still to come. */}
            <div aria-hidden="true" className="relative mt-3 min-w-0 flex-1">
              <div className="absolute inset-0 grid grid-rows-5 pt-4 pr-6 pb-10 pl-17">
                {[0, 1, 2, 3, 4].map(row => <span key={row} className="border-t border-border last:border-b" />)}
              </div>
              <Skeleton className="absolute right-6 bottom-10 left-17 h-2/5 rounded-none rounded-t-lg opacity-60" />
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

function VolumePlot({ data }: { data: GrossVolume }) {
  const reducedMotion = useReducedMotion()
  const { currency, points, currentMinor, previousMinor, hasData, hasPreviousData } = data
  const money = useMemo(() => {
    const locale = currency === "GHS" ? "en-GH" : "en"
    const total = new Intl.NumberFormat(locale, { style: "currency", currency })
    const axis = new Intl.NumberFormat(locale, { style: "currency", currency, notation: "compact", maximumFractionDigits: 2 })
    return { total, axis, factor: 10 ** (total.resolvedOptions().maximumFractionDigits ?? 2) }
  }, [currency])
  const series = useMemo(() => points.map(({ day, valueMinor }) => ({
    day,
    date: new Date(`${day}T12:00:00Z`),
    amount: valueMinor / money.factor,
  })), [money.factor, points])
  const labels = useMemo(() => series.map(({ date }) => (
    series.length <= 7 ? weekday.format(date) : shortDate.format(date)
  )), [series])
  const tooltipDates = useMemo(() => series.map(({ date }) => fullDate.format(date)), [series])

  const showRecordedVolume = hasData || previousMinor > 0
  const animate = showRecordedVolume && !reducedMotion
  const change = previousMinor > 0 ? (currentMinor - previousMinor) / previousMinor : undefined
  const TrendIcon = change && (change > 0 ? IconTrendingUp : IconTrendingDown)

  return (
    <>
      <div className="space-y-1">
        <p className={cn(
          "text-3xl leading-tight font-semibold tracking-tight wrap-anywhere tabular-nums",
          !hasData && !hasPreviousData && "text-muted-foreground/45",
        )}>
          {hasData || hasPreviousData ? money.total.format(currentMinor / money.factor) : "—"}
        </p>
        {change !== undefined && (
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm text-muted-foreground">
            <span className={cn("inline-flex items-center gap-1 font-medium tabular-nums", change > 0 && "text-green-700 dark:text-green-400", change < 0 && "text-destructive")}>
              {TrendIcon ? <TrendIcon aria-hidden="true" className="size-4" /> : null}
              {percentage.format(change)}
            </span>
            vs previous period
          </p>
        )}
        {!showRecordedVolume && <p className="mt-2 text-sm text-muted-foreground">No data yet</p>}
      </div>
      <div aria-hidden="true" className={cn("relative mt-3 min-w-0 flex-1", !showRecordedVolume && "pointer-events-none [&_svg]:opacity-50")}>
        <AreaChart key={showRecordedVolume ? "recorded" : "placeholder"} data={series}
          margin={{ top: 16, right: 24, bottom: 40, left: showRecordedVolume ? 68 : 24 }}
          animationDuration={animate ? 320 : 0} yDomainTween={animate} className="absolute inset-0 h-full touch-pan-y!">
          <Grid numTicksRows={5} stroke="var(--border)" fadeHorizontal={false} />
          {showRecordedVolume ? (
            <Area dataKey="amount" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.16} strokeWidth={2}
              curve={curveLinear} showMarkers={series.length === 1} animate={animate} />
          ) : <EmptyVolumeArea />}
          {showRecordedVolume && <YAxis numTicks={5} formatValue={value => money.axis.format(value)} />}
          <XAxis labels={labels} numTicks={{ base: 4, sm: 7 }} hoverEffect="none" />
          {showRecordedVolume && <ChartTooltip indicatorColor="var(--primary)" indicatorFadeEdges="none" showDatePill={false} dateLabels={tooltipDates}
            rows={point => [{ color: "var(--primary)", label: "Gross Volume", value: money.total.format(Number(point.amount)) }]} />}
        </AreaChart>
      </div>
      {showRecordedVolume && (
        <ul aria-label="Daily gross volume" className="sr-only">
          {series.map(({ day, date, amount }) => (
            <li key={day}><time dateTime={day}>{fullDate.format(date)}</time>{" "}{money.total.format(amount)}</li>
          ))}
        </ul>
      )}
    </>
  )
}
