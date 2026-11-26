"use client"

import { ListSkeleton } from "@/components/dashboard/kit/states"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useState } from "react"
import { api } from "../../../../convex/_generated/api"
import { openCulioSetupBooking } from "@/components/common/cal-trigger"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageBody, PageHeader } from "../kit/presentation"
import { useRunAction, useWorkspace, useWorkspaceQuery } from "../kit/workspace"
import { planBenefits, PlanCheckoutButton, planNames, priceLabel, type Frequency, type Pricing } from "./plan-checkout"

const panel = "space-y-3 rounded-xl border bg-card p-4 md:p-5"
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
    <PageHeader title="Compare plans" />
    {!data ? <ListSkeleton label="Loading plans…" /> : <>
      <div className="flex flex-wrap items-center gap-2" aria-label="Billing period" role="group">
        <Button variant={frequency === "monthly" ? "default" : "outline"} onClick={() => setFrequency("monthly")} aria-pressed={frequency === "monthly"}>Monthly</Button>
        <Button variant={frequency === "annual" ? "default" : "outline"} onClick={() => setFrequency("annual")} aria-pressed={frequency === "annual"}>Annual</Button>
        {data.canManage && data.portal && <PlanCheckoutButton businessId={businessId} plan={data.current} frequency={frequency} portal>Manage subscription</PlanCheckoutButton>}
      </div>
      {data.pricingIssue && <p className="text-sm text-muted-foreground">{data.pricingIssue}</p>}
      {data.canManage && data.paidTest && <Link href="/activate" className="w-fit underline underline-offset-4">Open the existing test checkout</Link>}
      {!data.canManage && <p className="text-sm text-muted-foreground">The workspace owner can make billing changes.</p>}
      <section aria-label="Plans" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {data.plans.map(offer => {
          const current = offer.key === data.current
          const price = frequency === "annual" ? offer.annual : offer.monthly
          const available = frequency === "annual" ? offer.canStartAnnual : offer.canStartMonthly
          return <article key={offer.key} id={offer.key} className={panel + (highlight === offer.key ? " ring-2 ring-primary" : "")}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="font-semibold">{planNames[offer.key]}</h2>
              {current ? <span className="rounded bg-muted px-2 py-0.5 text-xs">Current plan</span> :
                offer.key === "growth" && <span className="rounded bg-primary/10 px-2 py-0.5 text-xs">Recommended</span>}
            </div>
            <p className="text-xl font-semibold">{offer.key === "trial" ? "Free for 14 days" : price === null ? "Talk to us" :
              priceLabel(price, data.currency) + (frequency === "annual" ? " / year" : " / month")}</p>
            <p className="text-sm text-muted-foreground">{planBenefits[offer.key]}</p>
            {offer.key === "business" ? <Button variant="outline" onClick={() => run(openCulioSetupBooking)}>Contact sales</Button> :
              offer.key !== "trial" && price === null ? <a href="mailto:contact@culio.co" className="text-sm underline underline-offset-4">Contact Culio</a> :
                available && !data.portal && (!current || offer.key === "growth") && <PlanCheckoutButton businessId={businessId} plan={offer.key} frequency={frequency}>
                  {current ? "Renew Growth" : "Choose " + planNames[offer.key]}
                </PlanCheckoutButton>}
          </article>
        })}
      </section>
      <section className={panel}>
        <h2 className="font-semibold">Plan features and limits</h2>
        <div className="overflow-x-auto">
          <table role="table" data-responsive-table className="w-full whitespace-nowrap text-sm">
            <thead role="rowgroup"><tr role="row" className="border-b"><th role="columnheader" className="p-2 text-left" scope="col">Included</th>
              {data.plans.map(offer => <th role="columnheader" className="p-2" scope="col" key={offer.key}>{planNames[offer.key]}</th>)}</tr></thead>
            <tbody role="rowgroup">
              {limits.map(([key, label]) => <tr role="row" className="border-b" key={key}><th role="rowheader" data-card-title className="p-2 text-left font-medium" scope="row">{label}</th>
                {data.plans.map(offer => <td role="cell" data-label={planNames[offer.key]} className="p-2 text-center" key={offer.key}>{offer.limits[key]?.toLocaleString() ?? "Unlimited"}</td>)}</tr>)}
              {features.map(([key, label]) => <tr role="row" className="border-b last:border-0" key={key}><th role="rowheader" data-card-title className="p-2 text-left font-medium" scope="row">{label}</th>
                {data.plans.map(offer => <td role="cell" data-label={planNames[offer.key]} className="p-2 text-center" key={offer.key}>{offer.features[key] ? "Yes" : "—"}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      </section>
      <div className="grid gap-3 md:grid-cols-2">
        <Calculator data={data} />
        <section className={panel}>
          <h2 className="font-semibold">Add-ons</h2>
          <p className="text-sm text-muted-foreground">Contact Culio for pricing on SMS credits, seats, contacts, or branches.</p>
          {data.canManage && <Link className={buttonVariants({ variant: "outline", size: "sm" })} href="/dashboard/billing?credits=1">SMS credit packs</Link>}
          <div><a href="mailto:contact@culio.co" className="text-sm underline underline-offset-4">Talk to us about add-ons</a></div>
        </section>
      </div>
      <section className={panel}>
        <h2 className="font-semibold">Frequently asked questions</h2>
        {faq.map(([question, answer]) => <details className="border-t pt-2" key={question}>
          <summary className="cursor-pointer text-sm font-medium">{question}</summary>
          <p className="mt-2 text-sm text-muted-foreground">{answer}</p>
        </details>)}
      </section>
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
  return <section className={panel}>
    <h2 className="font-semibold">Usage calculator</h2>
    <div className="grid gap-2 sm:grid-cols-3">
      <label className="grid gap-1 text-sm">Contacts<Input type="number" min={0} step={1} value={contacts} onChange={event => setContacts(event.target.value)} /></label>
      <label className="grid gap-1 text-sm">Monthly SMS<Input type="number" min={0} step={1} value={sms} onChange={event => setSms(event.target.value)} /></label>
      <label className="grid gap-1 text-sm">Seats<Input type="number" min={1} step={1} value={seats} onChange={event => setSeats(event.target.value)} /></label>
    </div>
    <p aria-live="polite" className="text-sm">
      {suggested ? <>Plan that fits <strong>{planNames[suggested.key]}</strong>. Estimated SMS usage <strong>{Number(sms).toLocaleString()} credits</strong> per month for local messages of one segment each.</>
        : "Enter whole numbers and at least one seat to see a suggested plan."}
    </p>
  </section>
}
