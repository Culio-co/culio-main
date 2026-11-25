"use client"

import Link from "next/link"
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"
import type { FunctionReturnType } from "convex/server"
import { api } from "../../../../convex/_generated/api"
import { ChartCard, useWorkspace } from "@/components/dashboard/kit"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { scopedInbox, type Scope } from "./panels"

type Data = FunctionReturnType<typeof api.home.queries.charts>
type Action = { href: string; label: string }
const line = { count: { label: "Replies", color: "var(--primary)" } }

const sourceLabels: Record<string, string> = {
  manual: "Added manually", import: "Import", qr: "QR code", whatsapp_link: "WhatsApp link",
  website: "Website", instagram: "Instagram", google_business: "Google Business",
  ads: "Ads", referral: "Referral", inbound: "Inbound message", api: "API", sample: "Sample",
}
const stages: Record<Data["funnel"][number]["stage"], string> = {
  messages_sent: "Sent", messages_delivered: "Delivered", replies: "Replied", conversions: "Converted",
}

function formatDay(day: string) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(day + "T00:00:00Z"))
}

function percentage(numerator: number, denominator: number) {
  return denominator ? `${Math.round(numerator * 100 / denominator)}%` : "—"
}

function Hint({ text, action }: { text: string; action?: Action }) {
  return <div className="space-y-2 pt-2"><p>{text}</p>
    {action && <Link href={action.href} className="inline-block font-medium text-foreground underline underline-offset-4">{action.label}</Link>}
  </div>
}

function NoData({ children }: { children: string }) {
  return <p className="self-start rounded-md border border-dashed p-4 text-sm text-muted-foreground">{children}</p>
}

function Bars({ rows, tone }: { rows: { key?: string; label: string; value: number; display?: string }[]; tone: string }) {
  const max = Math.max(1, ...rows.map(row => row.value))
  return <ol className="space-y-3">
    {rows.map(row => (
      <li className="grid gap-1 text-sm" key={row.key ?? row.label}>
        <div className="flex justify-between gap-2"><span className="break-words">{row.label}</span><span className="shrink-0 tabular-nums">{row.display ?? row.value.toLocaleString()}</span></div>
        <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full" style={{ width: `${row.value * 100 / max}%`, background: tone }} />
        </div>
      </li>
    ))}
  </ol>
}

export function HomeCharts({ data, scope }: { data: Data; scope: Scope }) {
  const { can } = useWorkspace()
  const inbox = can("inbox.manage") ? { href: scopedInbox(scope), label: "Review replies in Inbox" } : undefined
  const campaigns = can("campaigns.manage") ? { href: "/dashboard/campaigns?tab=completed", label: "Review completed campaigns" } : { href: "/dashboard/analytics/campaigns", label: "Review campaign performance" }
  const sourceAction = can("channels.manage") ? { href: deepLinks.qr, label: "Create a QR code" } : { href: "/dashboard/analytics/lead-sources", label: "Review lead sources" }
  const firstSegment = data.topSegments[0]
  const segmentAction = firstSegment && can("campaigns.manage") ? { href: deepLinks.campaign({ segmentId: firstSegment.id }), label: "Follow up with the top segment" } : { href: "/dashboard/analytics/segments", label: "Review segment performance" }

  return (
    <section aria-label="Performance overview" className="min-w-0 space-y-3">
      <h2 className="text-lg font-semibold">Performance overview</h2>
      <div className="grid min-w-0 gap-3 md:grid-cols-2 [&>section]:min-w-0 [&>section]:content-start">
        <ChartCard title="Replies over time" insight={<Hint text="See how the number of replies changes over the selected period. Review busy days to see which conversations need a response." action={inbox} />}>
          {data.replies.some(point => point.count > 0) ? (
            <ChartContainer className="aspect-auto h-44 w-full min-w-0 md:h-56" config={line} aria-label="Replies by day">
              <LineChart data={data.replies} accessibilityLayer margin={{ top: 10, right: 15, left: 0, bottom: 5 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="day" tickFormatter={formatDay} minTickGap={32} tickLine={false} axisLine={false} />
                <YAxis width={33} allowDecimals={false} tickLine={false} axisLine={false} />
                <ChartTooltip content={<ChartTooltipContent labelFormatter={value => formatDay(String(value))} />} />
                <Line type="linear" dataKey="count" name="count" stroke="var(--color-count)" strokeWidth={2} dot={data.replies.length <= 7} isAnimationActive={false} />
              </LineChart>
            </ChartContainer>
          ) : <NoData>No replies in this period.</NoData>}
        </ChartCard>
        <ChartCard title={scope.channel ? "New enquiries by source" : "New leads by source"} insight={<Hint text="See which sources bring in new leads. Give people another way to reach you by placing a QR code where they already interact with your business." action={sourceAction} />}>
          {data.sources.length ? <Bars tone="color-mix(in srgb, var(--primary) 70%, var(--foreground))" rows={data.sources.map(row => ({ label: sourceLabels[row.source] ?? row.source, value: row.count }))} />
            : <NoData>No sources recorded in this period.</NoData>}
        </ChartCard>
        <ChartCard title="Campaign conversion funnel" insight={<Hint text="See how campaign activity moves from sending to delivery, replies, and recorded conversions in the selected period." action={campaigns} />}>
          {data.funnel.some(row => row.count > 0) ? <Bars tone="var(--primary)" rows={data.funnel.map(row => ({ label: stages[row.stage], value: row.count }))} />
            : <NoData>No campaign activity in this selection.</NoData>}
        </ChartCard>
        <ChartCard title="Channel performance" insight={<Hint text="Delivery and reply rates compare the totals in this period with messages sent. Use the channel filter to see each channel on its own." action={campaigns} />}>
          {!data.channels.some(row => row.sent > 0 || row.delivered > 0 || row.replies > 0) ? <NoData>No message activity in this selection.</NoData>
            : <table role="table" data-responsive-table className="w-full text-left text-sm">
              <thead role="rowgroup" className="text-xs text-muted-foreground"><tr role="row"><th role="columnheader" scope="col" className="pb-2">Channel</th><th role="columnheader" scope="col" className="pb-2 text-right">Sent</th><th role="columnheader" scope="col" className="pb-2 text-right">Delivered</th><th role="columnheader" scope="col" className="pb-2 text-right">Reply rate</th></tr></thead>
              <tbody role="rowgroup" className="md:divide-y md:border-t">{data.channels.map(row => (
                <tr key={row.channel} role="row">
                  <th role="rowheader" data-card-title scope="row" className="py-2 font-medium">{row.channel === "sms" ? "SMS" : "WhatsApp"}</th>
                  <td role="cell" data-label="Sent" className="text-right tabular-nums">{row.sent.toLocaleString()}</td>
                  <td role="cell" data-label="Delivered" className="text-right tabular-nums">{percentage(row.delivered, row.sent)}</td>
                  <td role="cell" data-label="Reply rate" className="text-right tabular-nums">{percentage(row.replies, row.sent)}</td>
                </tr>
              ))}</tbody>
            </table>}
        </ChartCard>
        <ChartCard title="Top customer segments" insight={<Hint text="Segments are ranked by reply rate after at least 30 sends. Use a segment with a higher response rate for a relevant follow-up." action={segmentAction} />}>
          {data.topSegments.length ? <Bars tone="var(--foreground)" rows={data.topSegments.map(row => ({ key: row.id, label: row.label, value: row.replies / row.sent, display: percentage(row.replies, row.sent) }))} />
            : <NoData>No segments reached 30 sends in this period.</NoData>}
        </ChartCard>
      </div>
    </section>
  )
}