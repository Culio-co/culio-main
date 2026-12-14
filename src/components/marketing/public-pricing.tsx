"use client"

import { IconTagFilled } from "@tabler/icons-react"
import { motion, MotionConfig, useReducedMotion } from "motion/react"
import Link from "next/link"
import { useState, type ReactNode } from "react"

import HalftoneBackground from "@/components/auth/halftone-background"
import { PlanComparison } from "@/components/marketing/plan-comparison"
import { Eyebrow } from "@/components/marketing/section-kit"
import { comparisonGroups } from "@/components/marketing/plan-comparison-data"
import { ActivationPlanCard, MoneyTicker } from "@/components/onboarding/activation-plan-card"
import { activationPlans, type ActivationPlan } from "@/components/onboarding/activation-plans"
import { PricingBillingTabs } from "@/components/onboarding/pricing-billing-tabs"
import { PricingCurrencyPicker } from "@/components/onboarding/pricing-currency-picker"
import { buttonVariants } from "@/components/ui/button"
import { CHRISTMAS_DISCOUNT_PERCENT, corePlanPrices, formatPrice, type DisplayCurrency } from "@/lib/activation-currency"
import { appHref } from "@/lib/site-urls"

import type { CoreBillingPeriod } from "../../../convex/lib/billing"
import { TRIAL_DAYS } from "../../../convex/lib/plans"
import { coreTermTotal } from "../../../convex/lib/regionalPricing"

const enterEase = [0.22, 1, 0.36, 1] as const

const periodLabels = {
    monthly: "month",
    annual: "year",
    "five-year": "5 years",
} as const

const signUp = appHref("/sign-up")

const planActions = {
    trial: { label: "Start free trial now", href: signUp, variant: "secondary" },
    core: { label: "Continue with Core", href: signUp, variant: "default" },
    enterprise: { label: "Contact sales", href: "/contact", variant: "secondary" },
} as const

function PlanAction({ plan }: { plan: ActivationPlan["id"] }) {
    const { label, href, variant } = planActions[plan]

    return (
        <Link
            href={href}
            className={buttonVariants({
                variant,
                className: plan === "enterprise" ? "h-9 w-full hover:bg-secondary dark:bg-white dark:text-black dark:hover:bg-white/90" : "h-9 w-full",
            })}
        >
            <span className="relative block overflow-hidden">
                <span className="block motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out motion-safe:group-hover/button:-translate-y-full motion-safe:group-focus-visible/button:-translate-y-full">
                    {label}
                </span>
                <span aria-hidden="true" className="absolute inset-0 translate-y-full motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out motion-safe:group-hover/button:translate-y-0 motion-safe:group-focus-visible/button:translate-y-0">
                    {label}
                </span>
            </span>
        </Link>
    )
}

export function PublicPricing({ initialCurrency }: { initialCurrency: DisplayCurrency }) {
    const reduced = useReducedMotion()
    const [currency, setCurrency] = useState(initialCurrency)
    const [period, setPeriod] = useState<CoreBillingPeriod>("annual")

    const regularTotal = coreTermTotal(corePlanPrices[currency], period)
    const offerTotal = regularTotal * (100 - CHRISTMAS_DISCOUNT_PERCENT) / 100

    const coreNote = currency === "EUR" || currency === "GBP"
        ? "Checkout is available in USD"
        : period === "five-year"
            ? "Paid once for five years"
            : currency === "GHS"
                ? "One-time MoMo payment in Ghana"
                : "Pay by card in USD"

    const cards = {
        trial: {
            price: <MoneyTicker amount={0} currency={currency} />,
            suffix: `/ ${TRIAL_DAYS} days`,
            promo: { label: `${TRIAL_DAYS} days to explore Culio`, note: "No card required" },
        },
        core: {
            price: (
                <span className="inline-flex flex-col">
                    <span className="text-sm font-normal tracking-normal text-muted-foreground">
                        <span className="sr-only">Regular price </span>
                        <s>{formatPrice(regularTotal, currency)}</s>
                    </span>
                    <MoneyTicker amount={offerTotal} currency={currency} />
                </span>
            ),
            suffix: `/${periodLabels[period]}`,
            promo: {
                label: `Save ${formatPrice(regularTotal - offerTotal, currency)} with the Christmas offer`,
                note: coreNote,
            },
        },
        enterprise: { price: "Custom" },
    }

    return (
        <MotionConfig reducedMotion="user">
            <section
                aria-labelledby="pricing-title"
                className="relative isolate flex min-h-[calc(100dvh-8rem)] flex-col bg-background text-foreground"
            >
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 mx-auto h-56 w-full max-w-[calc(100%-2rem)] overflow-hidden sm:h-64 md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312">
                    <HalftoneBackground subtle />
                </div>
                <div aria-hidden="true" className="mx-auto w-full max-w-[calc(100%-2rem)] grow border-x border-dashed md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312" />
                <header className="relative z-10 mx-auto w-full max-w-[calc(100%-2rem)] border-x border-dashed px-6 pt-20 pb-8 text-center md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312">
                    <div className="relative isolate mx-auto w-fit max-w-full before:pointer-events-none before:absolute before:-inset-3 before:-z-10 before:rounded-2xl before:bg-background before:shadow-[0_0_1rem_1rem_var(--background)]">
                        <Eyebrow icon={IconTagFilled} className="mx-auto">Pricing</Eyebrow>
                        <motion.h1
                            id="pricing-title"
                            initial={reduced ? false : { opacity: 0, y: 12, filter: "blur(8px)" }}
                            whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.8, ease: enterEase }}
                            className="mt-4 text-4xl md:text-5xl font-medium tracking-tight text-balance"
                        >
                            Choose your plan
                        </motion.h1>
                        <motion.p
                            initial={reduced ? false : { opacity: 0, y: 12 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.8, ease: enterEase, delay: 0.1 }}
                            className="mx-auto mt-2 max-w-sm text-base text-pretty text-muted-foreground"
                        >
                            Get {CHRISTMAS_DISCOUNT_PERCENT}% off Core with the Christmas offer.
                        </motion.p>
                        <PricingBillingTabs
                            period={period}
                            disabled={false}
                            onChange={setPeriod}
                        />
                        <p className="mx-auto mt-3 max-w-xs text-xs text-muted-foreground">
                            Self-serve checkout uses standard pricing.{" "}
                            <Link href="/contact" className="underline underline-offset-2">Contact us</Link>{" "}
                            about the Christmas offer.
                        </p>
                    </div>
                </header>
                <div id="plans" className="scroll-mt-18 border-y border-dashed">
                    {/* The page frame's edges run past the row; the row's own edges show only once it is narrower than the frame (2xl and up). */}
                    <div className="mx-auto w-full max-w-[calc(100%-2rem)] border-x border-dashed md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312">
                        <div className="mx-auto grid w-full min-w-0 grid-cols-1 md:grid-cols-3 xl:max-w-260 2xl:border-x 2xl:border-dashed">
                            {activationPlans.map((plan, index) => (
                                <ActivationPlanCard
                                    key={plan.id}
                                    plan={plan}
                                    index={index}
                                    action={<PlanAction plan={plan.id} />}
                                    {...cards[plan.id]}
                                />
                            ))}
                        </div>
                    </div>
                </div>
                <div className="relative z-40 border-b border-dashed">
                    <div className="mx-auto flex w-full max-w-[calc(100%-2rem)] justify-center border-x border-dashed px-6 py-3 md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312">
                        <PricingCurrencyPicker
                            currency={currency}
                            disabled={false}
                            placement="above"
                            onChange={setCurrency}
                        />
                    </div>
                </div>
                <PlanComparison
                    defaultPlan="core"
                    groups={comparisonGroups}
                    plans={activationPlans.map(plan => {
                        const card: { price: ReactNode; suffix?: string } = cards[plan.id]
                        return {
                            id: plan.id,
                            name: plan.name,
                            price: card.price,
                            suffix: card.suffix,
                            featured: plan.id === "core",
                            action: <PlanAction plan={plan.id} />,
                        }
                    })}
                />
                <div aria-hidden="true" className="mx-auto w-full max-w-[calc(100%-2rem)] grow basis-4 border-x border-dashed md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312" />
            </section>
        </MotionConfig>
    )
}
