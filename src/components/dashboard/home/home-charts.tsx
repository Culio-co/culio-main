"use client"

import { Bar } from "@/components/charts/bar"
import { BarChart } from "@/components/charts/bar-chart"
import { FunnelChart, type FunnelStage } from "@/components/charts/funnel-chart"
import { ChartCard, useWorkspace } from "@/components/dashboard/kit"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { cn } from "@/lib/utils"
import type { FunctionReturnType } from "convex/server"
import { useReducedMotion } from "motion/react"
import Link from "next/link"
import type { api } from "../../../../convex/_generated/api"
import { HomeSection } from "./section"

type Data = FunctionReturnType<typeof api.home.queries.charts>
type Action = { href: string; label: string }
const stages: Record<Data["funnel"][number]["stage"], string> = {
  messages_sent: "Sent", messages_delivered: "Delivered", replies: "Replied", conversions: "Converted",
}

function percentage(numerator: number, denominator: number) {
  return denominator ? `${Math.round(numerator * 100 / denominator)}%` : "—"
}

function Hint({ text, action }: { text: string; action: Action }) {
  return <div className="space-y-2 pt-2"><p>{text}</p>
    <Link href={action.href} className="inline-block font-medium text-foreground underline underline-offset-4">{action.label}</Link>
  </div>
}

function CampaignFunnel({ rows }: { rows: Data["funnel"] }) {
  const reduceMotion = useReducedMotion()
  const data: FunnelStage[] = rows.map(row => ({ label: stages[row.stage], value: row.count }))
  const sent = data[0]?.value ?? 0
  // Deliveries or replies in this period can come from earlier sends. Bklit scales against the first stage.
  const fitsFunnel = sent > 0 && data.every(stage => stage.value <= sent)

  return (
    <div className="grid gap-3">
      {fitsFunnel && (
        <div aria-hidden="true" className="min-w-0">
          <FunnelChart
            data={data}
            color="var(--primary)"
            className="max-h-44"
            showLabels={false}
            showValues={false}
            showPercentage={false}
            staggerDelay={reduceMotion ? 0 : 0.06}
            enterTransition={reduceMotion ? { duration: 0 } : undefined}
          />
        </div>
      )}
      <ol className="grid grid-cols-4 gap-1 text-center">
        {data.map(stage => (
          <li key={stage.label} className="grid gap-1 p-1">
            <span className="text-xs text-muted-foreground">{stage.label}</span>
            <span className="text-sm font-medium tabular-nums">{stage.value.toLocaleString()}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function SegmentReplyRates({ rows }: { rows: Data["topSegments"] }) {
  const reduceMotion = useReducedMotion()
  const data = rows.map(row => {
    const replyRate = row.sent ? row.replies / row.sent : 0
    return { id: row.id, replyRate, remainder: Math.max(0, 1 - replyRate) }
  })

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
      <ol className="grid auto-rows-fr">
        {rows.map(row => (
          <li key={row.id} className="flex min-h-10 items-center justify-between gap-2 py-1 text-sm">
            <span className="min-w-0 wrap-anywhere">{row.label}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">{percentage(row.replies, row.sent)}</span>
          </li>
        ))}
      </ol>
      <div aria-hidden="true" className="relative min-w-0">
        <BarChart
          data={data}
          xDataKey="id"
          orientation="horizontal"
          margin={{ top: 0, right: 2, bottom: 0, left: 0 }}
          barGap={0.45}
          className="absolute inset-0 h-full"
          stacked
        >
          <Bar dataKey="replyRate" fill="var(--primary)" lineCap={4} animate={!reduceMotion} />
          <Bar dataKey="remainder" fill="var(--muted)" lineCap={4} animate={false} />
        </BarChart>
      </div>
    </div>
  )
}

export function HomeCharts({ data }: { data: Data }) {
  const { can } = useWorkspace()
  const hasFunnel = data.funnel.some(row => row.count > 0)
  const firstSegment = data.topSegments[0]
  if (!hasFunnel && !firstSegment) return null

  const campaigns = can("campaigns.manage") ? { href: "/dashboard/campaigns?tab=completed", label: "Review completed campaigns" } : { href: "/dashboard/analytics/campaigns", label: "Review campaign performance" }
  const segmentAction = firstSegment && can("campaigns.manage") ? { href: deepLinks.campaign({ segmentId: firstSegment.id }), label: "Follow up with the top segment" } : { href: "/dashboard/analytics/segments", label: "Review segment performance" }

  return (
    <HomeSection className="@container">
      <section aria-label="Performance overview" className={cn("grid min-w-0 gap-3", hasFunnel && firstSegment && "@min-[53rem]:grid-cols-[minmax(0,7fr)_minmax(18rem,3fr)]")}>
        {hasFunnel && (
          <ChartCard title="Campaign conversion funnel"
            titleDescription="Campaign messages sent and delivered, plus replies and conversions recorded in the selected date range."
            insight={<Hint text="Deliveries, replies, and conversions can come from campaigns sent in an earlier period." action={campaigns} />}>
            <CampaignFunnel rows={data.funnel} />
          </ChartCard>
        )}
        {firstSegment && (
          <ChartCard title="Top customer segments"
            titleDescription="Up to five customer segments ranked by reply rate, with at least 30 messages sent in the selected date range."
            insight={<Hint text="Use a segment with a higher response rate for a relevant follow-up." action={segmentAction} />}>
            <SegmentReplyRates rows={data.topSegments} />
          </ChartCard>
        )}
      </section>
    </HomeSection>
  )
}
