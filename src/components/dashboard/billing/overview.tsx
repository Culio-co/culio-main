"use client"

import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { useAction, useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { api } from "../../../../convex/_generated/api"
import { usageMeterLabels } from "../../../../convex/lib/plans"
import { IconArrowRight, IconBrandWhatsapp, IconCoins, IconMessage, IconMessages } from "@tabler/icons-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { LocalBillingSwitch, useBillingSummary } from "@/components/onboarding/billing-controls"
import type { BillingSummary } from "../../../../convex/lib/billing"
import { ButtonSkeleton, LineSkeleton, Panel, PageBody, PageHeader, Pill, StatCard, StatGrid, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "../kit"
import { CreditDialog } from "./credit-dialog"
import { planNames } from "./plan-checkout"

type Overview = FunctionReturnType<typeof api.plans.queries.overview>
const statusNames = { trialing: "Trial active", trial_expired: "Trial ended", active: "Active", past_due: "Payment overdue" }
const reasons = { purchase: "Purchase", grant: "Grant", send: "Message charge", reserve: "Campaign reservation",
  release: "Reservation release", refund: "Refund", adjustment: "Adjustment" }
const number = (value: number) => value.toLocaleString()
const segments = 20
const headRow = "text-xs text-muted-foreground md:bg-muted/45"
const th = "h-10 px-3 text-left font-medium first:pl-4 last:pr-4"
const td = "px-3 py-3 first:pl-4 last:pr-4 md:border-t md:border-edge"
const row = "bg-card transition-colors md:hover:bg-muted/35"

const paymentColumns = ["Paid on", "Billing period", "Amount", "Access through"]
const ledgerColumns = ["Date", "Activity", "Change in available credits"]

/** One of the billing tables with its real headers over a few rows of bars. */
function TableSkeleton({ label, columns }: { label: string; columns: string[] }) {
  return <div role="status" className="min-w-0 overflow-x-auto">
    <span className="sr-only">{label}</span>
    <table aria-hidden data-responsive-table className="w-full text-sm whitespace-nowrap">
      <thead><tr className={headRow}>{columns.map(column => <th className={th} scope="col" key={column}>{column}</th>)}</tr></thead>
      <tbody>{[0, 1, 2].map(index => <tr className={row} key={index}>
        {columns.map((column, cell) => <td data-label={column} className={td} key={column}><LineSkeleton bar={cell === 0 ? "w-24" : ["w-20", "w-16", "w-14"][(index + cell) % 3]} /></td>)}
      </tr>)}</tbody>
    </table>
  </div>
}

function PortalButton({ children }: { children: string }) {
  const { businessId } = useWorkspace()
  const open = useAction(api.bachs.openPortal)
  const run = useRunAction()
  const [busy, setBusy] = useState(false)
  return <Button size="md" variant="outline" loading={busy} loadingText="Opening billing…" onClick={async () => {
    if (busy) return
    setBusy(true)
    try {
      const url = await run(() => open({ businessId }))
      if (url) window.location.assign(url)
    } finally { setBusy(false) }
  }}>{children}</Button>
}

/** A usage bar split into even segments, filled in orange as the meter climbs. */
function SegmentedBar({ label, used, limit, level }: { label: string; used: number; limit: number; level: number }) {
  const portion = Math.min(100, used / Math.max(limit, 1) * 100)
  const filled = used > 0 ? Math.max(1, Math.round(portion / (100 / segments))) : 0
  return <div role="progressbar" aria-label={label + " used"} aria-valuemin={0} aria-valuemax={Math.max(limit, 1)}
    aria-valuenow={Math.min(used, limit)} aria-valuetext={number(used) + " of " + number(limit)}
    className="flex h-2 gap-0.5">
    {Array.from({ length: segments }, (_, index) => <span key={index} aria-hidden className={cn("min-w-0 flex-1 rounded-[2px]",
      index < filled ? level >= 100 ? "bg-destructive" : "bg-primary" : "bg-muted")} />)}
  </div>
}

function Meter({ label, used, limit, level }: { label: string; used: number; limit: number | null; level: number }) {
  return <article className="grid min-w-0 content-start gap-2.5">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
      <h3 className="text-sm font-medium">{label}</h3>
      <p className="text-sm text-muted-foreground tabular-nums"><span className="font-medium text-foreground">{number(used)}</span>
        {limit === null ? " · Unlimited" : " / " + number(limit)}</p>
    </div>
    {limit !== null && <SegmentedBar label={label} used={used} limit={limit} level={level} />}
  </article>
}

function Stat({ label, value }: { label: string; value: number }) {
  return <div className="grid gap-0.5"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-xl font-semibold tracking-tight tabular-nums">{number(value)}</dd></div>
}

function DevelopmentAccess() {
  const billing = useQuery(api.billing.getMine)
  return billing ? <DevelopmentAccessControl initial={billing} /> : null
}

function DevelopmentAccessControl({ initial }: { initial: BillingSummary }) {
  const [billing, setBilling] = useBillingSummary(initial)
  return <LocalBillingSwitch billing={billing} onChange={setBilling} />
}

function Account({ data, date }: { data: Overview; date: (value: number) => string }) {
  const { account } = data
  const period = account.currentPeriodEnd
  const trial = !account.hasAccess && data.trialEndsAt && !account.paymentIssue
  const label = trial || account.prepaid ? "Access expires" : account.cancelAtPeriodEnd || account.testAccess ? "Access ends" : "Current period ends"
  const end = trial ? data.trialEndsAt : period
  const tone = account.paymentIssue || data.status === "past_due" || data.status === "trial_expired" ? "red" : data.status === "trialing" ? "orange" : "green"
  return <section className="grid min-w-0 content-start gap-4 rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-sm text-muted-foreground">Current plan</h2>
        <p className="mt-1 text-2xl font-semibold tracking-tight">{planNames[data.plan]}</p>
      </div>
      <Pill tone={tone}>{account.paymentIssue ? "Payment issue" : statusNames[data.status]}</Pill>
    </div>
    <div className="grid gap-1 text-sm">
      {end && <p><span className="text-muted-foreground">{label} </span><span className="font-medium">{date(end)}</span></p>}
      {account.frequency && account.hasAccess && <p className="text-muted-foreground">
        <span className="capitalize">{account.frequency}</span> billing{account.prepaid ? " · Prepaid" : ""}
      </p>}
    </div>
    <div className="flex flex-wrap items-center gap-3 border-t border-primary/15 pt-4">
      <Link className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline" href="/dashboard/billing/plans">
        {data.canManage ? "Change plan" : "Compare plans"} <IconArrowRight aria-hidden className="size-4" />
      </Link>
      {data.canManage && account.paymentIssue && account.hasPortal && <PortalButton>Update billing</PortalButton>}
    </div>
    {process.env.NODE_ENV === "development" && data.canGrantTestCredits && <DevelopmentAccess />}
  </section>
}

function History({ date, canManage, hasPortal }: { date: (value: number) => string; canManage: boolean; hasPortal: boolean }) {
  const payments = useWorkspacePaginatedQuery(api.plans.queries.prepaidInvoices, {}, 10)
  return <Panel title="Payment method and invoices" description={hasPortal
      ? canManage ? "View payment methods and subscription invoices in the Bachs portal." : "The workspace owner can view payment methods and subscription invoices in Bachs."
      : "Prepaid payments appear here once confirmed."}
    actions={canManage && hasPortal && <PortalButton>Open Bachs portal</PortalButton>}
    bodyClassName="overflow-hidden p-3 sm:p-3 md:p-0">
    {payments.status === "LoadingFirstPage" ? <TableSkeleton label="Loading payments…" columns={paymentColumns} />
      : !payments.results.length ? <p className="px-4 py-8 text-center text-sm text-muted-foreground">No prepaid payments.</p> : <div className="min-w-0 overflow-x-auto">
        <table role="table" data-responsive-table className="w-full text-sm whitespace-nowrap">
          <thead role="rowgroup"><tr role="row" className={headRow}>
            {paymentColumns.map(label => <th role="columnheader" className={th} scope="col" key={label}>{label}</th>)}
          </tr></thead>
          <tbody role="rowgroup">{payments.results.map(item => <tr role="row" className={row} key={item._id}>
            <td role="cell" data-label="Paid on" className={td}>{date(item.paidAt)}</td>
            <td role="cell" data-label="Billing period" className={cn(td, "capitalize")}>{item.frequency}</td>
            <td role="cell" data-label="Amount" className={cn(td, "font-medium tabular-nums")}>{new Intl.NumberFormat(undefined, { style: "currency", currency: item.currency }).format(item.amount)}</td>
            <td role="cell" data-label="Access through" className={cn(td, "text-muted-foreground")}>{date(item.accessUntil)}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    {payments.status === "CanLoadMore" && <div className="border-t border-edge px-4 py-3"><Button variant="outline" size="sm" onClick={() => payments.loadMore(10)}>More payments</Button></div>}
  </Panel>
}

function CreditLedger({ date }: { date: (value: number) => string }) {
  const ledger = useWorkspacePaginatedQuery(api.plans.queries.creditLedger, {}, 15)
  return <Panel title="SMS credit activity" bodyClassName="overflow-hidden p-3 sm:p-3 md:p-0">
    {ledger.status === "LoadingFirstPage" ? <TableSkeleton label="Loading credit activity…" columns={ledgerColumns} />
      : !ledger.results.length ? <p className="px-4 py-8 text-center text-sm text-muted-foreground">No credit activity yet.</p> : <div className="min-w-0 overflow-x-auto">
        <table role="table" data-responsive-table className="w-full text-sm whitespace-nowrap">
          <thead role="rowgroup"><tr role="row" className={headRow}>
            {ledgerColumns.map(label => <th role="columnheader" className={th} scope="col" key={label}>{label}</th>)}
          </tr></thead>
          <tbody role="rowgroup">{ledger.results.map(item => <tr role="row" className={row} key={item._id}>
            <td role="cell" data-label="Date" className={cn(td, "text-muted-foreground")}>{date(item.createdAt)}</td>
            <td role="cell" data-label="Activity" className={td}>{reasons[item.reason]}</td>
            <td role="cell" data-label="Change in available credits" className={cn(td, "font-medium tabular-nums", item.delta > 0 && "text-green-700 dark:text-green-400")}>{item.delta > 0 && "+"}{number(item.delta)}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    {(ledger.status === "CanLoadMore" || ledger.status === "LoadingMore") &&
      <div className="border-t border-edge px-4 py-3"><Button variant="outline" size="sm" loading={ledger.status === "LoadingMore"} loadingText="Loading…" onClick={() => ledger.loadMore(15)}>More credit activity</Button></div>}
  </Panel>
}

/** The billing page's frame: real cards, meter and stat labels; plan, balances, usage and dates still to come. */
function BillingSkeleton({ date }: { date: (value: number) => string }) {
  // Plain muted bars vanish on the plan card's orange tint.
  const onTint = "bg-primary/12"
  return <PageBody>
    <PageHeader title="Billing" description="Your plan, usage, SMS credits, and invoices." />
    <div aria-hidden className="grid gap-3 lg:grid-cols-2">
      <section className="grid min-w-0 content-start gap-4 rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm text-muted-foreground">Current plan</h2>
            <LineSkeleton className="mt-1 text-2xl" bar={cn("w-28", onTint)} />
          </div>
          <Skeleton className={cn("h-5.5 w-20 rounded-md", onTint)} />
        </div>
        <div className="grid gap-1 text-sm"><LineSkeleton bar={cn("w-52", onTint)} /></div>
        <div className="flex flex-wrap items-center gap-3 border-t border-primary/15 pt-4"><LineSkeleton className="text-sm" bar={cn("w-28", onTint)} /></div>
      </section>
      <section className="grid min-w-0 content-start gap-4 rounded-2xl border border-edge bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-medium tracking-tight">SMS credits</h2>
          <ButtonSkeleton className="w-36" />
        </div>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          {["Available", "Reserved for campaigns", "Total balance"].map(label => <div key={label} className="grid gap-0.5">
            <dt className="text-xs text-muted-foreground">{label}</dt><dd><LineSkeleton className="text-xl" bar="w-12" /></dd>
          </div>)}
        </dl>
      </section>
    </div>
    <Panel title="Plan usage" bodyClassName="sm:grid-cols-3 gap-5 sm:gap-6">
      {Object.values(usageMeterLabels).map(label => <article aria-hidden key={label} className="grid min-w-0 content-start gap-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <h3 className="text-sm font-medium">{label}</h3>
          <LineSkeleton className="text-sm" bar="w-16" />
        </div>
        <div className="flex h-2 animate-pulse gap-0.5 motion-reduce:animate-none">
          {Array.from({ length: segments }, (_, index) => <span key={index} className="min-w-0 flex-1 rounded-[2px] bg-muted" />)}
        </div>
      </article>)}
    </Panel>
    <section className="grid gap-3" aria-labelledby="messaging-usage">
      <div>
        <h2 id="messaging-usage" className="flex items-center gap-1.5 text-base font-medium tracking-tight">Messaging usage · <LineSkeleton bar="w-28" /></h2>
        <LineSkeleton className="mt-0.5 text-sm" bar="w-96" />
      </div>
      <StatGrid>
        <StatCard label="Live WhatsApp messages" value={<LineSkeleton bar="w-12" />} tint="green" icon={<IconBrandWhatsapp aria-hidden />} />
        <StatCard label="Recorded live SMS sends" value={<LineSkeleton bar="w-12" />} tint="sky" icon={<IconMessage aria-hidden />} />
        <StatCard label="Live SMS segments" value={<LineSkeleton bar="w-12" />} tint="indigo" icon={<IconMessages aria-hidden />} />
        <StatCard label="Recorded SMS credits used" value={<LineSkeleton bar="w-12" />} tint="orange" icon={<IconCoins aria-hidden />} />
      </StatGrid>
    </section>
    <CreditLedger date={date} />
    <Panel title="Payment method and invoices" description={<LineSkeleton bar="w-96" />} bodyClassName="overflow-hidden p-3 sm:p-3 md:p-0">
      <TableSkeleton label="Loading payments…" columns={paymentColumns} />
    </Panel>
    <span role="status" className="sr-only">Loading billing…</span>
  </PageBody>
}

export function BillingOverview() {
  const { businessId } = useWorkspace()
  return <WorkspaceBilling key={businessId} />
}

function WorkspaceBilling() {
  const { business } = useWorkspace()
  const data = useWorkspaceQuery(api.plans.queries.overview, {})
  const [showCredits, setShowCredits] = useState(false)
  const params = useSearchParams()
  const path = usePathname()
  const router = useRouter()
  const linked = params.get("credits") === "1"
  function dialogChange(open: boolean) {
    setShowCredits(open)
    if (!open && linked) {
      const query = new URLSearchParams(params.toString())
      query.delete("credits")
      router.replace(path + (query.size ? "?" + query.toString() : ""), { scroll: false })
    }
  }
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: business.timezone })
  if (!data) return <BillingSkeleton date={value => date.format(value)} />
  const month = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(data.period + "-01T00:00:00Z"))
  return <PageBody>
    <PageHeader title="Billing" description="Your plan, usage, SMS credits, and invoices." />
    <div className="grid gap-3 lg:grid-cols-2">
      <Account data={data} date={value => date.format(value)} />
      <section className="grid min-w-0 content-start gap-4 rounded-2xl border border-edge bg-card p-4 sm:p-5" aria-label="SMS credit balance">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-medium tracking-tight">SMS credits</h2>
          {data.canManage && <Button size="md" onClick={() => dialogChange(true)}>Add SMS credits</Button>}
        </div>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          <Stat label="Available" value={data.credits.available} /><Stat label="Reserved for campaigns" value={data.credits.reserved} />
          <Stat label="Total balance" value={data.credits.balance} />
        </dl>
        {!data.canManage && <p className="text-sm text-muted-foreground">Ask the workspace owner to add credits.</p>}
      </section>
    </div>
    <Panel title="Plan usage" bodyClassName="sm:grid-cols-3 gap-5 sm:gap-6">
      {(Object.keys(usageMeterLabels) as (keyof typeof usageMeterLabels)[]).map(key =>
        <Meter key={key} label={usageMeterLabels[key]} used={data.used[key]} limit={data.limits[key]} level={data.levels[key]} />)}
    </Panel>
    <section className="grid gap-3" aria-labelledby="messaging-usage">
      <div>
        <h2 id="messaging-usage" className="text-base font-medium tracking-tight">Messaging usage · {month}</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">{data.liveChannels
          ? "Your plan includes access to live channels. SMS sends use credits."
          : "Your plan includes demo messaging. Live usage appears here once live channels are available."}</p>
      </div>
      <StatGrid>
        <StatCard label="Live WhatsApp messages" value={number(data.whatsapp)} tint="green" icon={<IconBrandWhatsapp aria-hidden />} />
        <StatCard label="Recorded live SMS sends" value={number(data.smsMessages)} tint="sky" icon={<IconMessage aria-hidden />} />
        <StatCard label="Live SMS segments" value={number(data.smsSegments)} tint="indigo" icon={<IconMessages aria-hidden />} />
        <StatCard label="Recorded SMS credits used" value={number(data.creditsUsed)} tint="orange" icon={<IconCoins aria-hidden />} />
      </StatGrid>
    </section>
    <CreditLedger date={value => date.format(value)} />
    <History date={value => date.format(value)} canManage={data.canManage} hasPortal={data.account.hasPortal} />
    {data.canManage && <CreditDialog open={showCredits || linked} onOpenChange={dialogChange} packs={data.packs} canGrant={data.canGrantTestCredits} />}
  </PageBody>
}
