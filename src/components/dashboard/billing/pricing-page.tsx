"use client"

import { IconInfoCircle } from "@tabler/icons-react"
import { motion, MotionConfig, useReducedMotion } from "motion/react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useEffect, useState, type ReactNode } from "react"

import HalftoneBackground from "@/components/auth/halftone-background"
import { openCulioSetupBooking } from "@/components/common/cal-trigger"
import { comparisonGroups, type ComparisonValue } from "@/components/marketing/plan-comparison-data"
import { ActivationPlanCard, MoneyTicker } from "@/components/onboarding/activation-plan-card"
import { activationPlans, type ActivationPlan } from "@/components/onboarding/activation-plans"
import { PricingBillingTabs } from "@/components/onboarding/pricing-billing-tabs"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { corePlanPrices, formatPrice } from "@/lib/activation-currency"
import { cn } from "@/lib/utils"

import { api } from "../../../../convex/_generated/api"
import { TRIAL_DAYS, type PlanKey } from "../../../../convex/lib/plans"
import { coreTermTotal } from "../../../../convex/lib/regionalPricing"
import { PageBody } from "../kit/presentation"
import { LineSkeleton } from "../kit/states"
import { useRunAction, useWorkspace, useWorkspaceQuery } from "../kit/workspace"
import { planBenefits, PlanCheckoutButton, planNames, type Frequency, type Offer, type Pricing } from "./plan-checkout"

const enterEase = [0.22, 1, 0.36, 1] as const
const periodLabels = { monthly: "month", annual: "year", "five-year": "5 years" } as const
/** The catalog plan behind each public plan card. */
const catalogKeys = { trial: "trial", core: "growth", enterprise: "business" } as const satisfies Record<ActivationPlan["id"], PlanKey>
const actionClass = "h-9 w-full"
/** The centred column with dashed side rules, as on the activation page. Rows outside it carry the full-width rules. */
const column = "mx-auto w-full max-w-240 border-x border-dashed"

export function PricingPage() {
  const { businessId } = useWorkspace()
  return <WorkspacePricing key={businessId} />
}

function WorkspacePricing() {
  const data = useWorkspaceQuery(api.plans.queries.catalog, {})
  // No title strip: the plans header is the page heading, and the Core card manages an existing subscription.
  return <MotionConfig reducedMotion="user">
    <PageBody className="grid-rows-[minmax(0,1fr)] content-stretch pb-0 md:pb-0">
      {data ? <Plans data={data} /> : <PlansSkeleton />}
    </PageBody>
  </MotionConfig>
}

/** The button label rolls up on hover, as on the pricing and activation pages. */
function SlideLabel({ children }: { children: string }) {
  const roll = "motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out"
  return <span className="relative block overflow-hidden">
    <span className={cn("block", roll, "motion-safe:group-hover/button:-translate-y-full motion-safe:group-focus-visible/button:-translate-y-full")}>{children}</span>
    <span aria-hidden="true" className={cn("absolute inset-0 translate-y-full", roll, "motion-safe:group-hover/button:translate-y-0 motion-safe:group-focus-visible/button:translate-y-0")}>{children}</span>
  </span>
}

function CurrentBadge() {
  return <span className="inline-flex h-5 items-center rounded-md bg-primary/15 px-1.5 text-xs font-medium text-primary">Current plan</span>
}

function Note({ children }: { children: ReactNode }) {
  return <p className="mx-auto mt-4 flex max-w-md items-start justify-center gap-2 text-sm text-pretty text-muted-foreground">
    <IconInfoCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
    <span>{children}</span>
  </p>
}

function Plans({ data }: { data: Pricing }) {
  const reduced = useReducedMotion()
  const { businessId, entitlements } = useWorkspace()
  const run = useRunAction()
  const highlight = useSearchParams().get("highlight")
  const [period, setPeriod] = useState<Frequency>("annual")

  const { currency, current } = data
  const prices = corePlanPrices[currency]
  const annualSavings = prices.monthlyPrice * 12 - prices.annualTotal
  const fiveYearSavings = prices.monthlyPrice * 60 - coreTermTotal(prices, "five-year")
  const core = data.plans.find(plan => plan.key === "growth")
  const coreOpen = period === "monthly" ? core?.canStartMonthly : period === "annual" ? core?.canStartAnnual : core?.canStartFiveYear
  // Starter and Pro are no longer on the public pages; they show here only while on sale or in use.
  const otherPlans = data.plans.filter(plan => (plan.key === "starter" || plan.key === "pro") &&
    (plan.key === current || plan.monthly !== null || plan.annual !== null))

  useEffect(() => {
    if (highlight) document.getElementById("plan-" + highlight)?.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" })
  }, [highlight, reduced])

  const coreNote = data.paidTest ? "Test pricing is active on this account"
    : period === "five-year" ? "Paid once for five years"
      : currency === "GHS" ? "One-time MoMo payment"
        : period === "annual" ? `${formatPrice(prices.annualMonthlyPrice, currency)}/month, billed yearly` : "Billed monthly"
  const coreBlocked = !data.portal && !coreOpen && current !== "growth" && data.canManage && !data.paidTest
  const coreDetails = coreBlocked ? data.pricingIssue ?? "Checkout is unavailable right now. Please try again shortly." : undefined

  const unavailable = (label: string, variant: "default" | "secondary" = "secondary") =>
    <Button size="md" variant={variant} disabled className={actionClass}>{label}</Button>

  const cards: Record<ActivationPlan["id"], { price: ReactNode; suffix?: string; promo?: { label: string; note: string }; details?: string; action: ReactNode }> = {
    trial: {
      price: <MoneyTicker amount={0} currency={currency} />,
      suffix: `/ ${TRIAL_DAYS} days`,
      promo: current === "trial" && entitlements.status === "trialing"
        ? { label: `${TRIAL_DAYS} days to explore Culio`, note: "No card required" } : undefined,
      details: current === "trial" && entitlements.status === "trial_expired" ? "Your workspace has used its free trial." : undefined,
      action: unavailable(current !== "trial" ? "Trial complete" : entitlements.status === "trial_expired" ? "Trial ended" : "Current plan"),
    },
    core: {
      price: <MoneyTicker amount={coreTermTotal(prices, period)} currency={currency} />,
      suffix: `/${periodLabels[period]}`,
      promo: {
        label: period === "five-year"
          ? `Save ${formatPrice(fiveYearSavings, currency)} over five years`
          : `Save ${formatPrice(annualSavings, currency)} with yearly billing`,
        note: coreNote,
      },
      details: coreDetails,
      action: data.canManage && data.portal
        ? <PlanCheckoutButton businessId={businessId} plan="growth" frequency={period} portal className={actionClass}
          variant={current === "growth" ? "secondary" : "default"}>
          <SlideLabel>{current === "growth" ? "Manage subscription" : "Switch to Core"}</SlideLabel>
        </PlanCheckoutButton>
        : coreOpen
          ? <PlanCheckoutButton businessId={businessId} plan="growth" frequency={period} className={actionClass}>
            <SlideLabel>{current === "growth" ? "Renew Core" : currency === "GHS" ? "Pay with MoMo" : "Upgrade to Core"}</SlideLabel>
          </PlanCheckoutButton>
          : unavailable(current === "growth" ? "Current plan" : "Upgrade to Core", "default"),
    },
    enterprise: {
      price: "Custom",
      action: <Button size="md" variant="secondary" onClick={() => run(openCulioSetupBooking)}
        className={cn(actionClass, "hover:bg-secondary dark:bg-white dark:text-black dark:hover:bg-white/90")}>
        <SlideLabel>Contact sales</SlideLabel>
      </Button>,
    },
  }

  return <>
    {/* Edge to edge under the page header and down to the bottom, framed like the activation page. */}
    <div className="relative isolate -mx-4 -mt-4 flex flex-col bg-background md:-mx-6 md:-mt-6">
    <section aria-labelledby="plans-title">
      {/* The dither stays inside the column, clipped to its dashed rules. */}
      <header className={cn(column, "relative isolate overflow-hidden px-6 pt-14 pb-8 text-center")}>
        <HalftoneBackground subtle />
        <div className="relative isolate mx-auto w-fit max-w-full before:pointer-events-none before:absolute before:-inset-3 before:-z-10 before:rounded-2xl before:bg-background before:shadow-[0_0_1rem_1rem_var(--background)]">
          <motion.h1 id="plans-title"
            initial={reduced ? false : { opacity: 0, y: 12, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.8, ease: enterEase }}
            className="text-3xl font-medium tracking-tight text-balance md:text-4xl">
            {current === "trial" ? "Choose your plan" : "Your plan, your pace"}
          </motion.h1>
          <motion.p
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: enterEase, delay: 0.1 }}
            className="mx-auto mt-2 max-w-sm text-sm text-pretty text-muted-foreground md:text-base">
            {current === "trial"
              ? "Go live with Core when your agent is ready."
              : <>You’re on <span className="font-medium text-foreground">{planNames[current]}</span>. Compare plans or change how you pay.</>}
          </motion.p>
          <PricingBillingTabs period={period} disabled={false}
            yearlyDiscount={Math.round(annualSavings / (12 * prices.monthlyPrice) * 100)}
            fiveYearDiscount={Math.round(fiveYearSavings / (60 * prices.monthlyPrice) * 100)}
            onChange={setPeriod} />
        </div>
        {!data.canManage && <Note>Only the workspace owner can change plans or billing.</Note>}
        {data.canManage && data.paidTest && <Note>
          Test pricing is active for this account. <Link href="/activate" className="font-medium text-foreground underline underline-offset-4">Open the test checkout</Link>
        </Note>}
      </header>
      <div className="border-y border-dashed">
      <div className={cn(column, "@container")}>
        <div className="grid grid-cols-1 @3xl:grid-cols-3">
          {activationPlans.map((plan, index) => {
            const key = catalogKeys[plan.id]
            return <ActivationPlanCard key={plan.id} id={"plan-" + key} plan={plan} index={index} layout="container"
              badge={current === key && <CurrentBadge />}
              className={cn(highlight === key && "ring-2 ring-primary ring-inset")}
              {...cards[plan.id]} />
          })}
        </div>
      </div>
      </div>
      {otherPlans.length > 0 && <div className="border-b border-dashed">
        <div className={column}><OtherPlans data={data} plans={otherPlans} period={period} highlight={highlight} /></div>
      </div>}
    </section>
    <div aria-hidden="true" className={cn(column, "h-12")} />

    <Comparison columns={activationPlans.map(plan => ({
      id: plan.id, name: plan.name, price: cards[plan.id].price, suffix: cards[plan.id].suffix,
      featured: plan.id === "core", current: catalogKeys[plan.id] === current,
    }))} />
    <div aria-hidden="true" className={cn(column, "grow basis-12")} />
    </div>
  </>
}

/**
 * The plans page before the catalog loads: the same frame, cards and comparison table (all static), with the heading,
 * prices and buttons, which depend on the workspace's plan and currency, as bars.
 */
function PlansSkeleton() {
  const price = (plan: ActivationPlan) => plan.id === "enterprise" ? "Custom" : <LineSkeleton className="inline-flex align-baseline" bar="w-20" />
  const suffix = (plan: ActivationPlan) => plan.id === "trial" ? `/ ${TRIAL_DAYS} days` : plan.id === "core" ? `/${periodLabels.annual}` : undefined
  return <div className="relative isolate -mx-4 -mt-4 flex flex-col bg-background md:-mx-6 md:-mt-6">
    <span role="status" className="sr-only">Loading plans…</span>
    <section aria-hidden>
      <header className={cn(column, "relative isolate overflow-hidden px-6 pt-14 pb-8 text-center")}>
        <HalftoneBackground subtle />
        <div className="relative isolate mx-auto w-fit max-w-full before:pointer-events-none before:absolute before:-inset-3 before:-z-10 before:rounded-2xl before:bg-background before:shadow-[0_0_1rem_1rem_var(--background)]">
          <LineSkeleton className="justify-center text-3xl md:text-4xl" bar="w-72" />
          <LineSkeleton className="mx-auto mt-2 max-w-sm justify-center text-sm md:text-base" bar="w-80" />
          {/* PricingBillingTabs with Yearly picked; the discounts depend on the currency, so their badges are bars. */}
          <div className="mx-auto mt-6 flex w-fit max-w-full items-center rounded-[10px] bg-muted/50 p-1 ring ring-border/50 dark:bg-background">
            {["Monthly", "Yearly", "5 years"].map((label, index) => <span key={label} className={cn(
              "relative flex h-8 items-center justify-center gap-1 rounded-lg px-2 text-sm leading-none font-medium whitespace-nowrap",
              index === 1 ? "bg-background shadow-sm dark:bg-muted" : "opacity-65")}>
              {label}{index > 0 && <Skeleton className="h-4.5 w-12 rounded-md bg-primary/15" />}
            </span>)}
          </div>
        </div>
      </header>
      <div className="border-y border-dashed">
        <div className={cn(column, "@container")}>
          <div className="grid grid-cols-1 @3xl:grid-cols-3">
            {activationPlans.map((plan, index) => <ActivationPlanCard key={plan.id} plan={plan} index={index} layout="container"
              price={price(plan)} suffix={suffix(plan)} action={<Skeleton className="h-9 w-full rounded-xl" />}
              promo={plan.id === "core" ? { label: <LineSkeleton bar="w-52" />, note: <LineSkeleton bar="w-40" /> } : undefined} />)}
          </div>
        </div>
      </div>
    </section>
    <div aria-hidden="true" className={cn(column, "h-12")} />
    <Comparison columns={activationPlans.map(plan => ({ id: plan.id, name: plan.name, price: price(plan), suffix: suffix(plan), featured: plan.id === "core", current: false }))} />
    <div aria-hidden="true" className={cn(column, "grow basis-12")} />
  </div>
}

/** Starter and Pro, in a strip under the main cards. They have no five-year term, so that period shows yearly prices. */
function OtherPlans({ data, plans, period, highlight }: { data: Pricing; plans: Offer[]; period: Frequency; highlight: string | null }) {
  const { businessId } = useWorkspace()
  const frequency = period === "monthly" ? "monthly" : "annual"
  return <div>
    <h3 className="px-5 pt-5 text-sm text-muted-foreground">Other plans</h3>
    <ul className="divide-y divide-dashed">
      {plans.map(offer => {
        const current = offer.key === data.current
        const price = frequency === "annual" ? offer.annual : offer.monthly
        const open = frequency === "annual" ? offer.canStartAnnual : offer.canStartMonthly
        return <li key={offer.key} id={"plan-" + offer.key}
          className={cn("flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4", highlight === offer.key && "ring-2 ring-primary ring-inset")}>
          <div className="min-w-0 flex-1 basis-56">
            <p className="flex items-center gap-2 font-medium">{planNames[offer.key]}{current && <CurrentBadge />}</p>
            <p className="text-sm text-muted-foreground">{planBenefits[offer.key]}</p>
          </div>
          <p className="text-xl font-medium tracking-tight tabular-nums">
            {price === null ? "Talk to us" : formatPrice(price, data.currency)}
            {price !== null && <span className="text-sm font-normal text-muted-foreground">/{periodLabels[frequency]}</span>}
          </p>
          {!current && open && !data.portal && <PlanCheckoutButton businessId={businessId} plan={offer.key} frequency={frequency} variant="outline" className="h-9">
            {"Choose " + planNames[offer.key]}
          </PlanCheckoutButton>}
        </li>
      })}
    </ul>
  </div>
}

function ComparisonMark({ value, featured }: { value: ComparisonValue; featured?: boolean }) {
  if (value === true) return <>
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={cn("size-5", featured ? "text-primary" : "text-foreground")}>
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <path d="m8 12.25 2.75 2.75 5.25-6" stroke="white" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round"
        className={featured ? undefined : "dark:stroke-black"} />
    </svg>
    <span className="sr-only">Included</span>
  </>
  if (value === false) return <>
    <span aria-hidden="true" className="block h-px w-2.5 bg-muted-foreground/60" />
    <span className="sr-only">Not included</span>
  </>
  return <span className="tabular-nums">{value}</span>
}

function Comparison({ columns }: {
  columns: { id: string; name: string; price: ReactNode; suffix?: string; featured: boolean; current: boolean }[]
}) {
  const shade = (featured: boolean) => featured && "bg-muted/50"
  return <section aria-labelledby="compare-title" className="border-y border-dashed">
    <div className={cn(column, "@container")}>
    <div className="border-b border-dashed px-5 pt-10 pb-6">
      <h2 id="compare-title" className="text-2xl font-medium tracking-tight text-balance md:text-3xl">Compare plans</h2>
      <p className="mt-1.5 text-sm text-muted-foreground md:text-base">Every feature, side by side.</p>
    </div>
    {/* A scroll box would stop the header sticking, so it only scrolls sideways when the column is too narrow for the table. */}
    <div className="@max-2xl:overflow-x-auto">
      {/* Separate borders, so each sticky header cell keeps its own rule. */}
      <table className="w-full table-fixed border-separate border-spacing-0 text-sm @max-2xl:min-w-[40rem]">
        <colgroup><col className="w-[34%]" />{columns.map(column => <col key={column.id} />)}</colgroup>
        <thead className="sticky top-0 z-10">
          <tr>
            <th scope="col" className="border-b border-dashed bg-background px-5 py-4 text-left align-bottom font-normal text-muted-foreground">Features</th>
            {columns.map(column => <th key={column.id} scope="col"
              className={cn("border-b border-l border-dashed bg-background px-4 py-4 text-left align-bottom font-normal",
                column.featured && "bg-linear-to-b from-muted/50 to-muted/50")}>
              <span className="flex flex-wrap items-center gap-2 text-base font-medium">{column.name}{column.current && <CurrentBadge />}</span>
              <span className="mt-1 flex items-baseline gap-1">
                <span className="text-2xl font-medium tracking-tighter tabular-nums">{column.price}</span>
                {column.suffix && <span className="text-xs text-muted-foreground">{column.suffix}</span>}
              </span>
            </th>)}
          </tr>
        </thead>
        {comparisonGroups.map((group, groupIndex) => <tbody key={group.title}>
          <tr>
            <th scope="colgroup" colSpan={columns.length + 1}
              className={cn("bg-muted/40 px-5 py-2.5 text-left font-medium", groupIndex > 0 && "border-t border-dashed")}>{group.title}</th>
          </tr>
          {group.rows.map(row => <tr key={row.label} className="group/row">
            <th scope="row" className="border-t border-dashed px-5 py-3 text-left font-normal transition-colors group-hover/row:bg-primary/5">{row.label}</th>
            {columns.map((column, index) => <td key={column.id}
              className={cn("border-t border-l border-dashed px-4 py-3 text-muted-foreground transition-colors group-hover/row:bg-primary/5 group-hover/row:text-foreground", shade(column.featured))}>
              <ComparisonMark value={row.values[index] ?? false} featured={column.featured} />
            </td>)}
          </tr>)}
        </tbody>)}
      </table>
    </div>
    </div>
  </section>
}
