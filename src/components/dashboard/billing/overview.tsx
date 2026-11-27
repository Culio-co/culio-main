"use client"

import { ListSkeleton } from "@/components/dashboard/kit/states"

import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { useAction, useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { api } from "../../../../convex/_generated/api"
import { usageMeterLabels } from "../../../../convex/lib/plans"
import { Button } from "@/components/ui/button"
import { LocalBillingSwitch, useBillingSummary } from "@/components/onboarding/billing-controls"
import type { BillingSummary } from "../../../../convex/lib/billing"
import { PageBody, PageHeader, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "../kit"
import { CreditDialog } from "./credit-dialog"

type Overview = FunctionReturnType<typeof api.plans.queries.overview>
const planNames = { trial: "Free Trial", starter: "Starter", growth: "Growth", pro: "Pro", business: "Business" }
const statusNames = { trialing: "Trial active", trial_expired: "Trial ended", active: "Active", past_due: "Payment overdue" }
const reasons = { purchase: "Purchase", grant: "Grant", send: "Message charge", reserve: "Campaign reservation",
  release: "Reservation release", refund: "Refund", adjustment: "Adjustment" }
const box = "min-w-0 space-y-3 rounded-xl border bg-card p-4 md:p-5"
const number = (value: number) => value.toLocaleString()

function PortalButton({ children }: { children: string }) {
  const { businessId } = useWorkspace()
  const open = useAction(api.bachs.openPortal)
  const run = useRunAction()
  const [busy, setBusy] = useState(false)
  return <Button variant="outline" loading={busy} onClick={async () => {
    if (busy) return
    setBusy(true)
    try {
      const url = await run(() => open({ businessId }))
      if (url) window.location.assign(url)
    } finally { setBusy(false) }
  }}>{children}</Button>
}

function Meter({ label, used, limit, level }: { label: string; used: number; limit: number | null; level: number }) {
  const portion = limit ? Math.min(100, used / limit * 100) : 0
  return <article className={box}>
    <h3 className="text-sm font-medium text-muted-foreground">{label}</h3>
    <p className="text-xl font-semibold tabular-nums">{number(used)} <span className="text-sm font-normal text-muted-foreground">
      {limit === null ? "· Unlimited" : "/ " + number(limit)}
    </span></p>
    {limit !== null && <div role="progressbar" aria-label={label + " used"} aria-valuemin={0} aria-valuemax={Math.max(limit, 1)}
      aria-valuenow={Math.min(used, limit)} aria-valuetext={number(used) + " of " + number(limit)}
      className="h-2 overflow-hidden rounded-full bg-muted">
      <div className={`h-full rounded-full ${level >= 100 ? "bg-destructive" : "bg-primary"}`} style={{ width: portion + "%" }} />
    </div>}
  </article>
}

function Stat({ label, value }: { label: string; value: number }) {
  return <div><dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-lg font-semibold tabular-nums">{number(value)}</dd></div>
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
  return <section className={box}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-sm font-medium text-muted-foreground">Current plan</h2>
        <p className="text-2xl font-semibold">{planNames[data.plan]}</p>
      </div>
      <p className={`rounded-md px-2 py-1 text-sm font-medium ${account.paymentIssue ? "bg-destructive/10 text-destructive" : "bg-muted"}`}>
        {account.paymentIssue ? "Payment issue" : statusNames[data.status]}
      </p>
    </div>
    {end && <div className="text-sm"><span className="text-muted-foreground">{label} </span>{date(end)}</div>}
    {account.frequency && account.hasAccess && <p className="text-sm text-muted-foreground">
      {account.frequency === "annual" ? "Annual" : "Monthly"} billing{account.prepaid ? " · Prepaid" : ""}
    </p>}
    <div className="flex flex-wrap items-center gap-3">
      <Link className="text-sm font-medium underline underline-offset-4" href="/dashboard/billing/plans">
        {data.canManage ? "Change plan" : "Compare plans"}
      </Link>
      {data.canManage && account.paymentIssue && account.hasPortal && <PortalButton>Update billing</PortalButton>}
    </div>
    {process.env.NODE_ENV === "development" && data.canGrantTestCredits && <DevelopmentAccess />}
  </section>
}

function History({ date, canManage, hasPortal }: { date: (value: number) => string; canManage: boolean; hasPortal: boolean }) {
  const payments = useWorkspacePaginatedQuery(api.plans.queries.prepaidInvoices, {}, 10)
  return <section className={box}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">Payment method and invoices</h2>
      {canManage && hasPortal && <PortalButton>Open Bachs portal</PortalButton>}
    </div>
    <p className="text-sm text-muted-foreground">{hasPortal
      ? canManage ? "View payment methods and subscription invoices in the Bachs portal." : "The workspace owner can view payment methods and subscription invoices in Bachs."
      : "Prepaid payments appear here once confirmed."}</p>
    {payments.status === "LoadingFirstPage" ? <ListSkeleton label="Loading invoices…" />
      : !payments.results.length ? <p className="text-sm text-muted-foreground">No prepaid payments.</p> : <div className="overflow-x-auto">
        <table role="table" data-responsive-table className="w-full whitespace-nowrap text-left text-sm">
          <thead role="rowgroup"><tr role="row" className="border-b text-muted-foreground">
            {["Paid on", "Billing period", "Amount", "Access through"].map(label => <th role="columnheader" className="px-2 py-2 font-medium" scope="col" key={label}>{label}</th>)}
          </tr></thead>
          <tbody role="rowgroup">{payments.results.map(row => <tr role="row" className="border-b last:border-0" key={row._id}>
            <td role="cell" data-label="Paid on" className="px-2 py-2">{date(row.paidAt)}</td>
            <td role="cell" data-label="Billing period" className="px-2 py-2 capitalize">{row.frequency}</td>
            <td role="cell" data-label="Amount" className="px-2 py-2">{new Intl.NumberFormat(undefined, { style: "currency", currency: row.currency }).format(row.amount)}</td>
            <td role="cell" data-label="Access through" className="px-2 py-2">{date(row.accessUntil)}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    {payments.status === "CanLoadMore" && <Button variant="outline" size="sm" onClick={() => payments.loadMore(10)}>More payments</Button>}
  </section>
}

function CreditLedger({ date }: { date: (value: number) => string }) {
  const ledger = useWorkspacePaginatedQuery(api.plans.queries.creditLedger, {}, 15)
  return <section className={box}>
    <h2 className="font-semibold">SMS credit activity</h2>
    {ledger.status === "LoadingFirstPage" ? <ListSkeleton label="Loading activity…" />
      : !ledger.results.length ? <p className="text-sm text-muted-foreground">No credit activity yet.</p> : <div className="overflow-x-auto">
        <table role="table" data-responsive-table className="w-full whitespace-nowrap text-left text-sm">
          <thead role="rowgroup"><tr role="row" className="border-b text-muted-foreground">
            {["Date", "Activity", "Change in available credits"].map(label => <th role="columnheader" className="px-2 py-2 font-medium" scope="col" key={label}>{label}</th>)}
          </tr></thead>
          <tbody role="rowgroup">{ledger.results.map(row => <tr role="row" className="border-b last:border-0" key={row._id}>
            <td role="cell" data-label="Date" className="px-2 py-2">{date(row.createdAt)}</td>
            <td role="cell" data-label="Activity" className="px-2 py-2">{reasons[row.reason]}</td>
            <td role="cell" data-label="Change in available credits" className="px-2 py-2 tabular-nums">{row.delta > 0 && "+"}{number(row.delta)}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    {(ledger.status === "CanLoadMore" || ledger.status === "LoadingMore") &&
      <Button variant="outline" size="sm" loading={ledger.status === "LoadingMore"} onClick={() => ledger.loadMore(15)}>More credit activity</Button>}
  </section>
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
  if (!data) return <PageBody><PageHeader title="Billing" /><ListSkeleton label="Loading billing…" /></PageBody>
  const month = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(data.period + "-01T00:00:00Z"))
  return <PageBody>
    <PageHeader title="Billing" />
    <div className="grid gap-3 lg:grid-cols-2">
      <Account data={data} date={value => date.format(value)} />
      <section className={box} aria-label="SMS credit balance">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">SMS credits</h2>
          {data.canManage && <Button onClick={() => dialogChange(true)}>Add SMS credits</Button>}
        </div>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <Stat label="Available" value={data.credits.available} /><Stat label="Reserved for campaigns" value={data.credits.reserved} />
          <Stat label="Total balance" value={data.credits.balance} />
        </dl>
        {!data.canManage && <p className="text-sm text-muted-foreground">Ask the workspace owner to add credits.</p>}
      </section>
    </div>
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Plan usage</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {(Object.keys(usageMeterLabels) as (keyof typeof usageMeterLabels)[]).map(key =>
          <Meter key={key} label={usageMeterLabels[key]} used={data.used[key]} limit={data.limits[key]} level={data.levels[key]} />)}
      </div>
    </section>
    <section className={box}>
      <h2 className="font-semibold">Messaging usage · {month}</h2>
      <p className="text-sm text-muted-foreground">{data.liveChannels
        ? "Your plan includes access to live channels. SMS sends use credits."
        : "Your plan includes demo messaging. Live usage appears here once live channels are available."}</p>
      <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Live WhatsApp messages" value={data.whatsapp} /><Stat label="Recorded live SMS sends" value={data.smsMessages} />
        <Stat label="Live SMS segments" value={data.smsSegments} /><Stat label="Recorded SMS credits used" value={data.creditsUsed} />
      </dl>
    </section>
    <CreditLedger date={value => date.format(value)} />
    <History date={value => date.format(value)} canManage={data.canManage} hasPortal={data.account.hasPortal} />
    {data.canManage && <CreditDialog open={showCredits || linked} onOpenChange={dialogChange} packs={data.packs} canGrant={data.canGrantTestCredits} />}
  </PageBody>
}
