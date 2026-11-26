"use client"

import { ListSkeleton } from "@/components/dashboard/kit/states"

import Link from "next/link"
import type { FunctionReturnType } from "convex/server"
import { IconArrowUpRight, IconChevronRight } from "@tabler/icons-react"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import type { Permission } from "../../../../convex/core/permissions"
import { Money, RelativeTime, StatCard, useWorkspace } from "@/components/dashboard/kit"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { deepLinks } from "@/lib/dashboard/deep-links"

export type Scope = { branchId?: Id<"branches">; channel?: "whatsapp" | "sms" }
export type HomeCards = FunctionReturnType<typeof api.home.queries.summary>
type Metric = HomeCards[number]["metric"]
type Destination = { href: string; permission: Permission }
const revenue = { href: "/dashboard/analytics/revenue", permission: "analytics.view" } satisfies Destination

export function scopedInbox(scope: Scope, filter?: string) {
  const params = new URLSearchParams()
  if (filter) params.set("filter", filter)
  if (scope.branchId) params.set("branchId", scope.branchId)
  if (scope.channel) params.set("channel", scope.channel)
  return "/dashboard/inbox" + (params.size ? `?${params}` : "")
}

const labels: Record<Metric, string> = {
  enquiries_new: "New enquiries", replies: "Replies received", campaigns_sent: "Campaigns sent",
  conversions: "Bookings or conversions", reactivated: "Dormant customers reactivated",
  opt_outs: "Opt-outs", revenue: "Estimated revenue influenced",
}

function comparison(current: number, prior: number) {
  if (prior === 0) return current > 0 ? "New" : "0% vs previous period"
  const delta = ((current - prior) / Math.abs(prior)) * 100
  const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1, signDisplay: "exceptZero" }).format(delta)
  return `${number}% vs previous period`
}

export function MetricCards({ cards, scope }: { cards: HomeCards; scope: Scope }) {
  const { business, can } = useWorkspace()
  const routes: Record<Metric, Destination> = {
    enquiries_new: { href: scopedInbox(scope, "open"), permission: "inbox.manage" },
    replies: { href: scopedInbox(scope), permission: "inbox.manage" },
    campaigns_sent: { href: "/dashboard/campaigns?tab=completed", permission: "campaigns.manage" },
    conversions: revenue, reactivated: revenue, revenue,
    opt_outs: { href: "/dashboard/settings/consent", permission: "settings.manage" },
  }
  return (
    <section aria-label="Summary metrics" className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
      {cards.map(card => {
        const route = routes[card.metric]
        const money = card.metric === "revenue"
        const value = (number: number) => money ? <Money minor={number} currency={business.currency} /> : number.toLocaleString()
        const body = <StatCard label={labels[card.metric]} value={value(card.current)}
          split={<div className="space-y-2">
            <p className="text-sm text-muted-foreground">{comparison(card.current, card.prior)}</p>
            <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
              {(!scope.channel || scope.channel === "whatsapp") && <span>WhatsApp {value(card.whatsapp)}</span>}
              {(!scope.channel || scope.channel === "sms") && <span>SMS {value(card.sms)}</span>}
            </p>
            </div>} />
        return can(route.permission)
          ? <Link className="group relative min-w-0 rounded-xl transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary [&>section]:h-full [&>section]:transition-colors group-hover:[&>section]:border-primary/50"
              key={card.metric} href={route.href}>{body}<IconArrowUpRight aria-hidden size={15} className="absolute top-3 right-3 text-muted-foreground" /></Link>
          : <div key={card.metric} className="min-w-0 [&>section]:h-full">{body}</div>
      })}
    </section>
  )
}

export function AttentionQueue({ rows }: { rows?: FunctionReturnType<typeof api.home.queries.attention> }) {
  return (
    <section aria-label="Needs attention" className="min-w-0 rounded-xl border bg-card p-5">
      <h2 className="text-lg font-semibold">Needs attention</h2>
      {!rows ? <p role="status" className="mt-2 text-sm text-muted-foreground">Checking your workspace…</p>
        : !rows.length ? <p className="mt-2 text-sm text-muted-foreground">You’re all caught up.</p>
          : <ul className="mt-2 divide-y">
            {rows.map(row => (
              <li key={row.kind} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="flex min-w-0 items-center gap-2">
                  <Badge variant={row.severity === "critical" ? "destructive" : "outline"}
                    className={row.severity === "warning" ? "border-amber-500/55 bg-amber-500/10 text-amber-800 dark:text-amber-300" : undefined}>
                    <span className="sr-only">{row.severity} priority, </span>{row.count >= 100 ? "100+" : row.count}
                  </Badge>
                  <div className="min-w-0"><p className="text-sm font-medium">{row.title}</p><p className="text-xs text-muted-foreground">{row.ownerLabel}</p></div>
                </div>
                <Link href={row.href} className="text-sm underline-offset-4 hover:underline">{row.cta}<span className="sr-only">, {row.title}</span></Link>
              </li>
            ))}
          </ul>}
    </section>
  )
}

type Activity = FunctionReturnType<typeof api.home.queries.activity>["page"]
export function RecentActivity({ entries, pending, more, loadMore, clearFilters }: {
  entries: Activity; pending: boolean; more: boolean; loadMore: () => void; clearFilters?: () => void
}) {
  return (
    <section aria-label="Recent activity" className="min-w-0 rounded-xl border bg-card p-5">
      <h2 className="text-lg font-semibold">Recent activity</h2>
      {!entries.length && (pending ? <ListSkeleton label="Loading activity…" className="mt-2" /> :
        <div className="mt-2 space-y-2">
          <p role="status" className="text-sm text-muted-foreground">No activity for this selection.</p>
          {clearFilters && <Button size="sm" variant="outline" onClick={clearFilters}>Clear activity filters</Button>}
        </div>)}
      {entries.length > 0 && (
        <ul className="mt-2 divide-y">
          {entries.map(entry => (
            <li className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm" key={entry.id}
              data-defer-row={entries.length > 25 ? true : undefined}>
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                {entry.href ? <Link className="wrap-anywhere underline-offset-4 hover:underline" href={entry.href}>{entry.summary}</Link> : <span className="wrap-anywhere">{entry.summary}</span>}
                {entry.sample && <Badge variant="outline">Sample</Badge>}
              </div>
              <span className="shrink-0 text-xs text-muted-foreground"><RelativeTime at={entry.at} /></span>
            </li>
          ))}
        </ul>
      )}
      {more && <Button className="mt-2" size="sm" variant="outline" disabled={pending} onClick={loadMore}>
        {pending ? "Loading…" : "Load more activity"}
      </Button>}
    </section>
  )
}

const actions = [
  { key: "promos", label: "Send a promo", href: deepLinks.campaign({ goal: "promo" }), permission: "campaigns.manage" },
  { key: "leads", label: "Follow up new leads", href: deepLinks.campaign({ goal: "enquiry_follow_up" }), permission: "campaigns.manage" },
  { key: "winback", label: "Bring back inactive customers", href: deepLinks.campaign({ goal: "winback" }), permission: "campaigns.manage" },
  { key: "enquiries", label: "Create a QR code", href: deepLinks.qr, permission: "channels.manage" },
  { key: "contacts", label: "Import contacts", href: deepLinks.importContacts, permission: "contacts.edit" },
  { key: "performance", label: "Review campaign performance", href: "/dashboard/campaigns?tab=completed", permission: "campaigns.manage" },
] as const satisfies ReadonlyArray<Destination & { key: string; label: string }>

export function QuickActions() {
  const { can, business } = useWorkspace()
  const preferred = business.mainGoal === "reminders" || business.mainGoal === "reviews" ? "leads" : business.mainGoal
  const allowed = actions.filter(action => can(action.permission))
    .sort((a, b) => Number(b.key === preferred) - Number(a.key === preferred))
  if (!allowed.length) return null
  return (
    <section aria-label="Quick actions" className="min-w-0 rounded-xl border bg-card p-5">
      <h2 className="text-lg font-semibold">Quick actions</h2>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {allowed.map(action => (
          <Link key={action.key} href={action.href} className="flex items-center justify-between gap-2 rounded-md border p-3 text-sm font-medium hover:bg-muted">
            {action.label}<IconChevronRight size={16} className="shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        ))}
      </div>
    </section>
  )
}

export function Insights({ insights }: { insights?: FunctionReturnType<typeof api.home.queries.insights> }) {
  const { can } = useWorkspace()
  return (
    <section aria-label="Insights" className="min-w-0 rounded-xl border bg-card p-5">
      <h2 className="text-lg font-semibold">Insights</h2>
      {!insights?.length ? <p className="mt-2 text-sm text-muted-foreground">
        {insights ? "Insights appear when there’s enough activity to make a comparison." : "Looking for patterns…"}
      </p> : <ul className="mt-2 divide-y text-sm">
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
      </ul>}
    </section>
  )
}