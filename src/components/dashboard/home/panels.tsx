"use client"

import { useWorkspace } from "@/components/dashboard/kit"
import { CardTitleHelp } from "@/components/dashboard/kit/card-title-help"
import { Button } from "@/components/ui/button"
import { LineSkeleton } from "@/components/dashboard/kit/states"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { cn } from "@/lib/utils"
import { IconPlus, IconTrendingDown, IconTrendingUp } from "@tabler/icons-react"
import type { FunctionReturnType } from "convex/server"
import Image from "next/image"
import Link from "next/link"
import { api } from "../../../../convex/_generated/api"
import { zonedParts } from "../../../../convex/lib/time"
import type { HomeDateFilter } from "./date-toolbar"

type HomeCards = FunctionReturnType<typeof api.home.queries.summary>

export function HomeGreeting() {
  const { business, member, can, now } = useWorkspace()
  const { hour } = zonedParts(now, business.timezone)
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"

  return (
    <header className="@container">
      <div className="flex flex-col items-start justify-between gap-3 @min-[32rem]:flex-row @min-[32rem]:items-center">
        <div className="min-w-0 wrap-anywhere">
          <h1 className="text-xl leading-tight font-medium tracking-tight">
            {greeting}, <span className="capitalize">{member.name.split(" ")[0]}</span>
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Let&apos;s turn your customer conversations into your next booking.
          </p>
        </div>
        {can("campaigns.manage") && (
          <Button size="md" nativeButton={false} render={<Link href={deepLinks.campaign()} />}>
            <IconPlus />
            Create Campaign
          </Button>
        )}
      </div>
    </header>
  )
}

const metricCards = [
  {
    metric: "enquiries_new", label: "New Enquiries", iconSrc: "/assets/icons/analytics/enquiries.png",
    description: "New customer enquiries recorded during the selected date range.",
    tint: "text-orange-500",
  },
  {
    metric: "replies", label: "Replies Received", iconSrc: "/assets/icons/analytics/replies.png",
    description: "Incoming replies received in the selected range within seven days of an outbound message.",
    tint: "text-indigo-500",
  },
  {
    metric: "campaigns_sent", label: "Campaigns", iconSrc: "/assets/icons/sidebar/campaigns.png",
    description: "Campaigns launched during the selected date range.",
    tint: "text-sky-500",
  },
  {
    metric: "conversions", label: "Conversions", iconSrc: "/assets/icons/analytics/conversions.png",
    description: "Recorded outcomes in the selected range, including bookings, sales, quotes, and visits.",
    tint: "text-green-600",
  },
] as const

const placeholderBars = ["h-[45%] bg-current/12", "h-[70%] bg-current/20", "h-1/2 bg-current/8", "h-[72%] bg-current/16", "h-full bg-current/25"]

function comparison(current: number, prior: number) {
  if (prior === 0) return current > 0 ? "New" : "0% vs previous period"
  const delta = ((current - prior) / Math.abs(prior)) * 100
  const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1, signDisplay: "exceptZero" }).format(delta)
  return `${number}% vs previous period`
}

function EnquiryPerformance({ current, prior, filter }: { current: number; prior: number; filter: HomeDateFilter }) {
  const delta = current - prior
  const Trend = delta < 0 ? IconTrendingDown : IconTrendingUp
  const period = typeof filter === "string"
    ? { "1": "yesterday", "7": "last week", "30": "previous 30 days", "90": "previous 90 days" }[filter]
    : "previous period"
  const change = prior > 0
    ? (delta / prior).toLocaleString(undefined, { style: "percent", maximumFractionDigits: 1 })
    : current > 0 ? `+${current.toLocaleString()} ${current === 1 ? "enquiry" : "enquiries"}` : "No change"

  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm text-muted-foreground">
      <span className={cn("inline-flex items-center gap-1 font-medium tabular-nums", delta > 0 && "text-green-700 dark:text-green-400", delta < 0 && "text-destructive")}>
        {delta !== 0 && <Trend aria-hidden className="size-4" />}
        {delta > 0 && prior > 0 && <span className="sr-only">Up </span>}
        {change}
      </span>
      <span>vs {period}</span>
    </p>
  )
}

export function MetricCards({ cards, filter }: { cards?: HomeCards; filter: HomeDateFilter }) {
  return (
    <section aria-label="Summary metrics" className="@container">
      {!cards && <span role="status" className="sr-only">Loading metrics…</span>}
      <div className="grid gap-3 @min-[28rem]:grid-cols-2 @min-[56rem]:grid-cols-4" aria-busy={!cards}>
        {metricCards.map(({ metric, label, iconSrc, description, tint }) => {
          const card = cards?.find(item => item.metric === metric)

          return (
            <article key={metric} className="flex min-w-0 flex-col gap-2 rounded-[1.125rem] border bg-muted/65 p-1.5">
              <div className="flex min-w-0 items-center gap-2.5 px-1 pt-0.5">
                <Image src={iconSrc} alt="" width={32} height={32} unoptimized className="size-8 shrink-0" />
                <h2 className="min-w-0 text-base leading-tight font-medium tracking-tight wrap-anywhere">
                  <CardTitleHelp description={description}>{label}</CardTitleHelp>
                </h2>
              </div>
              <div className="flex min-h-30 min-w-0 flex-1 items-end justify-between gap-2 rounded-xl border border-edge bg-card px-4 py-4">
                {!cards ? (
                  <div aria-hidden className="w-full">
                    <LineSkeleton className="text-3xl leading-none" bar="w-12" />
                    <LineSkeleton className="mt-2 text-sm" bar="w-32" />
                    <LineSkeleton className="mt-1 text-xs" bar="w-36" />
                  </div>
                ) : metric === "enquiries_new" && card ? (
                  <div className="min-w-0 wrap-anywhere">
                    <p className="text-3xl leading-none font-semibold tracking-tight tabular-nums">{card.current.toLocaleString()}</p>
                    <EnquiryPerformance current={card.current} prior={card.prior} filter={filter} />
                  </div>
                ) : card && (card.current !== 0 || card.prior !== 0) ? (
                  <div className="min-w-0 wrap-anywhere">
                    <p className="text-3xl leading-none font-semibold tracking-tight tabular-nums">{card.current.toLocaleString()}</p>
                    <p className="mt-2 text-sm text-muted-foreground">{comparison(card.current, card.prior)}</p>
                    <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                      <span>WhatsApp {card.whatsapp.toLocaleString()}</span>
                      <span>SMS {card.sms.toLocaleString()}</span>
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0">
                      <p aria-hidden className="mb-2 text-3xl leading-none font-semibold text-muted-foreground/45">—</p>
                      <p className="max-w-28 text-sm leading-5 text-muted-foreground">No data yet</p>
                    </div>
                    <div aria-hidden className={cn("flex h-14 w-[38%] max-w-28 min-w-12 shrink-0 items-end gap-1", tint)}>
                      {placeholderBars.map(bar => <div key={bar} className={cn("flex-1 rounded-xs ring-1 ring-current/5 ring-inset", bar)} />)}
                    </div>
                  </>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export function Insights({ insights }: { insights?: FunctionReturnType<typeof api.home.queries.insights> }) {
  const { can } = useWorkspace()
  if (!insights?.length) return null

  return (
    <section aria-label="Insights" className="min-w-0 rounded-xl border bg-card p-5">
      <h2 className="text-lg font-semibold">
        <CardTitleHelp description="Standout reply rates and lead sources for the selected date range.">Insights</CardTitleHelp>
      </h2>
      <ul className="mt-2 divide-y text-sm">
        {insights.map(insight => {
          const href = insight.kind === "segment" && insight.segmentId && can("campaigns.manage")
            ? deepLinks.campaign({ segmentId: insight.segmentId })
            : insight.kind === "source" ? "/dashboard/analytics/lead-sources" : "/dashboard/analytics/campaigns"
          return <li className="space-y-1 py-3" key={insight.kind}>
            <p>{insight.text}</p>
            <Link className="underline underline-offset-4" href={href}>
              {insight.kind === "segment" && can("campaigns.manage") ? "Follow up with this segment" : "Review performance"}
            </Link>
          </li>
        })}
      </ul>
    </section>
  )
}
