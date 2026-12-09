"use client"

import { ListSkeleton } from "@/components/dashboard/kit/states"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useState } from "react"
import { api } from "../../../../convex/_generated/api"
import { openCulioSetupBooking } from "@/components/common/cal-trigger"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { IconCheck, IconChevronDown } from "@tabler/icons-react"
import { cn } from "@/lib/utils"
import { PageBody, PageHeader, Panel, Pill } from "../kit/presentation"
import { useRunAction, useWorkspace, useWorkspaceQuery } from "../kit/workspace"
import { planBenefits, PlanCheckoutButton, planNames, priceLabel, type Frequency, type Pricing } from "./plan-checkout"

const th = "h-10 px-3 font-medium first:pl-4 last:pr-4"
const td = "px-3 py-2.5 first:pl-4 last:pr-4 md:border-t md:border-edge"
const periodClass = "inline-flex h-7 items-center rounded-md px-3 text-sm text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-primary/8 aria-pressed:font-medium aria-pressed:text-primary focus-visible:outline-2 focus-visible:outline-ring"
const features = [
  ["campaign_builder", "Campaign builder"], ["automations", "Automations"], ["live_channels", "Live messaging"],
  ["saved_replies", "Saved replies"], ["segment_builder", "Segment builder"], ["qr_capture", "QR lead capture"],
  ["review_referral_flows", "Review and referral flows"], ["standard_analytics", "Standard analytics"],
  ["advanced_analytics", "Advanced analytics"], ["custom_fields", "Custom fields"], ["multi_branch", "Multiple branches"],
  ["role_permissions", "Advanced role permissions"], ["integrations", "Integrations"], ["api_webhooks", "API and webhooks"],
  ["sla_tools", "SLA tools"], ["advanced_automations", "Advanced automations"],
] as const
const limits = [["contacts", "Contacts"], ["seats", "Team seats"], ["activeAutomations", "Active automations"], ["branches", "Branches"], ["businesses", "Businesses"]] as const
const faq = [
  ["What can I do during the trial?", "The 14-day trial includes demo messaging while you explore the inbox and campaign tools."],
  ["How does annual billing work?", "The listed annual price is the full amount charged for the year."],
  ["Are SMS credits included?", "Live SMS uses credits. Contact Culio for current pack pricing."],
  ["Will my data be kept if access expires?", "Your workspace data stays available. Live sending requires a paid plan with active access."],
]

export function PricingPage() {
  const { businessId } = useWorkspace()
  return <WorkspacePricing key={businessId} />
}

function WorkspacePricing() {
  const data = useWorkspaceQuery(api.plans.queries.catalog, {})
  const [frequency, setFrequency] = useState<Frequency>("monthly")
  const highlight = useSearchParams().get("highlight")
  const { businessId } = useWorkspace()
  const run = useRunAction()
  return <PageBody>
    <PageHeader title="Compare plans" description="Pick the plan that fits how your team works today."
      actions={data?.canManage && data.portal && <PlanCheckoutButton businessId={businessId} plan={data.current} frequency={frequency} variant="outline" portal>Manage subscription</PlanCheckoutButton>} />
    {!data ? <ListSkeleton label="Loading plans…" /> : <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex gap-0.5 rounded-lg border border-edge bg-card p-0.5 shadow-xs" aria-label="Billing period" role="group">
          <button type="button" className={periodClass} onClick={() => setFrequency("monthly")} aria-pressed={frequency === "monthly"}>Monthly</button>
          <button type="button" className={periodClass} onClick={() => setFrequency("annual")} aria-pressed={frequency === "annual"}>Annual</button>
        </div>
      </div>
      {data.pricingIssue && <p className="text-sm text-muted-foreground">{data.pricingIssue}</p>}
      {data.canManage && data.paidTest && <Link href="/activate" className="w-fit underline underline-offset-4">Open the existing test checkout</Link>}
      {!data.canManage && <p className="text-sm text-muted-foreground">The workspace owner can make billing changes.</p>}
      <section aria-label="Plans" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data.plans.map(offer => {
          const current = offer.key === data.current
          const price = frequency === "annual" ? offer.annual : offer.monthly
          const available = frequency === "annual" ? offer.canStartAnnual : offer.canStartMonthly
          const recommended = offer.key === "growth"
          return <article key={offer.key} id={offer.key} className={cn("flex min-w-0 flex-col gap-3 rounded-2xl border border-edge bg-card p-5",
            recommended && "border-primary ring-1 ring-primary/30", current && !recommended && "bg-primary/5", highlight === offer.key && "ring-2 ring-primary")}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="text-base font-medium tracking-tight">{planNames[offer.key]}</h2>
              {current ? <Pill tone="green">Current plan</Pill> : recommended && <Pill tone="orange">Recommended</Pill>}
            </div>
            <p className="text-2xl font-semibold tracking-tight">{offer.key === "trial" ? "Free for 14 days" : price === null ? "Talk to us" :
              <>{priceLabel(price, data.currency)}<span className="text-sm font-normal text-muted-foreground">{frequency === "annual" ? " / year" : " / month"}</span></>}</p>
            <p className="text-sm text-muted-foreground">{planBenefits[offer.key]}</p>
            <div className="mt-auto pt-2">
            {offer.key === "business" ? <Button variant="outline" className="w-full" onClick={() => run(openCulioSetupBooking)}>Contact sales</Button> :
              offer.key !== "trial" && price === null ? <a href="mailto:contact@culio.co" className="text-sm font-medium text-primary underline-offset-4 hover:underline">Contact Culio</a> :
                available && !data.portal && (!current || offer.key === "growth") && <PlanCheckoutButton businessId={businessId} plan={offer.key} frequency={frequency}
                  className="w-full" variant={recommended ? "default" : "outline"}>
                  {current ? "Renew Growth" : "Choose " + planNames[offer.key]}
                </PlanCheckoutButton>}
            </div>
          </article>
        })}
      </section>
      <Panel title="Plan features and limits" bodyClassName="overflow-hidden p-3 sm:p-3 md:p-0">
        <div className="min-w-0 overflow-x-auto">
          <table role="table" data-responsive-table className="w-full text-sm whitespace-nowrap">
            <thead role="rowgroup"><tr role="row" className="text-xs text-muted-foreground md:bg-muted/45"><th role="columnheader" className={cn(th, "text-left")} scope="col">Included</th>
              {data.plans.map(offer => <th role="columnheader" className={cn(th, "text-center", offer.key === "growth" && "text-primary")} scope="col" key={offer.key}>{planNames[offer.key]}</th>)}</tr></thead>
            <tbody role="rowgroup">
              {limits.map(([key, label]) => <tr role="row" className="bg-card md:hover:bg-muted/35" key={key}><th role="rowheader" data-card-title className={cn(td, "text-left font-medium")} scope="row">{label}</th>
                {data.plans.map(offer => <td role="cell" data-label={planNames[offer.key]} className={cn(td, "text-center tabular-nums")} key={offer.key}>{offer.limits[key]?.toLocaleString() ?? "Unlimited"}</td>)}</tr>)}
              {features.map(([key, label]) => <tr role="row" className="bg-card md:hover:bg-muted/35" key={key}><th role="rowheader" data-card-title className={cn(td, "text-left font-medium")} scope="row">{label}</th>
                {data.plans.map(offer => <td role="cell" data-label={planNames[offer.key]} className={cn(td, "text-center")} key={offer.key}>{offer.features[key]
                  ? <><IconCheck aria-hidden className="inline size-4 text-primary" /><span className="sr-only">Yes</span></>
                  : <span className="text-muted-foreground">—</span>}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      </Panel>
      <div className="grid gap-3 md:grid-cols-2">
        <Calculator data={data} />
        <Panel title="Add-ons" description="Contact Culio for pricing on SMS credits, seats, contacts, or branches.">
          <div className="flex flex-wrap items-center gap-3">
            {data.canManage && <Link className={buttonVariants({ variant: "outline" })} href="/dashboard/billing?credits=1">SMS credit packs</Link>}
            <a href="mailto:contact@culio.co" className="text-sm font-medium text-primary underline-offset-4 hover:underline">Talk to us about add-ons</a>
          </div>
        </Panel>
      </div>
      <Panel title="Frequently asked questions" bodyClassName="gap-0 py-1 sm:py-1">
        <div className="divide-y divide-edge">
        {faq.map(([question, answer]) => <details className="group py-3" key={question}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
            {question}<IconChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>
          <p className="mt-2 text-sm text-muted-foreground">{answer}</p>
        </details>)}
        </div>
      </Panel>
    </>}
  </PageBody>
}

function Calculator({ data }: { data: Pricing }) {
  const { usage } = useWorkspace()
  const [contacts, setContacts] = useState(String(usage.contactCount))
  const [sms, setSms] = useState("0")
  const [seats, setSeats] = useState("1")
  const valid = [contacts, sms, seats].every(value => /^\d{1,9}$/.test(value)) && Number(seats) > 0
  const matching = valid ? data.plans.filter(offer => offer.key !== "trial" &&
    Number(contacts) <= (offer.limits.contacts ?? Infinity) && Number(seats) <= (offer.limits.seats ?? Infinity) &&
    (!Number(sms) || offer.features.live_channels)) : []
  const suggested = matching.find(offer => offer.monthly !== null || offer.annual !== null) ?? matching[0]
  return <Panel title="Usage calculator" description="Estimate the plan you need from your numbers.">
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="grid gap-1.5 text-sm font-medium">Contacts<Input className="font-normal" type="number" min={0} step={1} value={contacts} onChange={event => setContacts(event.target.value)} /></label>
      <label className="grid gap-1.5 text-sm font-medium">Monthly SMS<Input className="font-normal" type="number" min={0} step={1} value={sms} onChange={event => setSms(event.target.value)} /></label>
      <label className="grid gap-1.5 text-sm font-medium">Seats<Input className="font-normal" type="number" min={1} step={1} value={seats} onChange={event => setSeats(event.target.value)} /></label>
    </div>
    <p aria-live="polite" className="rounded-lg bg-muted/60 px-3 py-2.5 text-sm">
      {suggested ? <>Plan that fits <strong>{planNames[suggested.key]}</strong>. Estimated SMS usage <strong>{Number(sms).toLocaleString()} credits</strong> per month for local messages of one segment each.</>
        : "Enter whole numbers and at least one seat to see a suggested plan."}
    </p>
  </Panel>
}
