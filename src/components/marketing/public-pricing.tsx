"use client"

import { motion, MotionConfig, useReducedMotion } from "motion/react"
import Link from "next/link"
import { useState } from "react"

import HalftoneBackground from "@/components/auth/halftone-background"
import { ActivationPlanCard, MoneyTicker } from "@/components/onboarding/activation-plan-card"
import { activationPlans, type ActivationPlan } from "@/components/onboarding/activation-plans"
import { PricingBillingTabs } from "@/components/onboarding/pricing-billing-tabs"
import { PricingCurrencyPicker } from "@/components/onboarding/pricing-currency-picker"
import { buttonVariants } from "@/components/ui/button"
import { corePlanPrices, formatPrice, type DisplayCurrency } from "@/lib/activation-currency"
import { appHref } from "@/lib/site-urls"
import { cn } from "@/lib/utils"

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

export function PublicPricing({ initialCurrency, embedded }: {
    initialCurrency: DisplayCurrency
    embedded: boolean
}) {
    const reduced = useReducedMotion()
    const [currency, setCurrency] = useState(initialCurrency)
    const Heading = embedded ? motion.h2 : motion.h1
    const [period, setPeriod] = useState<CoreBillingPeriod>("annual")

    const prices = corePlanPrices[currency]
    const yearlyBase = prices.monthlyPrice * 12
    const fiveYearBase = prices.monthlyPrice * 60
    const yearlySavings = yearlyBase - prices.annualTotal
    const fiveYearSavings = fiveYearBase - coreTermTotal(prices, "five-year")
    const total = coreTermTotal(prices, period)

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
            price: <MoneyTicker amount={total} currency={currency} />,
            suffix: `/${periodLabels[period]}`,
            promo: {
                label: period === "five-year"
                    ? `Save ${formatPrice(fiveYearSavings, currency)} over five years`
                    : `Save ${formatPrice(yearlySavings, currency)} with yearly billing`,
                note: coreNote,
            },
        },
        enterprise: { price: "Custom" },
    }

    return (
        <MotionConfig reducedMotion="user">
            <section
                aria-labelledby="pricing-title"
                className={cn(
                    "relative isolate flex flex-col bg-background text-foreground",
                    !embedded && "min-h-[calc(100dvh-8rem)]",
                )}
            >
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 mx-auto h-56 w-full max-w-[calc(100%-2rem)] overflow-hidden sm:h-64 md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312">
                    <HalftoneBackground subtle />
                </div>
                <div aria-hidden="true" className="mx-auto w-full max-w-[calc(100%-2rem)] grow border-x border-dashed md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312" />
                <header className="relative z-10 mx-auto w-full max-w-[calc(100%-2rem)] border-x border-dashed px-6 pt-20 pb-8 text-center md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312">
                    <div className="relative isolate mx-auto w-fit max-w-full before:pointer-events-none before:absolute before:-inset-3 before:-z-10 before:rounded-2xl before:bg-background before:shadow-[0_0_1rem_1rem_var(--background)]">
                        <Heading
                            id="pricing-title"
                            initial={reduced ? false : { opacity: 0, y: 12, filter: "blur(8px)" }}
                            whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.8, ease: enterEase }}
                            className="text-4xl md:text-5xl font-medium tracking-tight text-balance"
                        >
                            Choose your plan
                        </Heading>
                        <motion.p
                            initial={reduced ? false : { opacity: 0, y: 12 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.8, ease: enterEase, delay: 0.1 }}
                            className="mx-auto mt-2 max-w-sm text-base text-pretty text-muted-foreground"
                        >
                            Try your agent for {TRIAL_DAYS} days or go live with Core.
                        </motion.p>
                        <PricingBillingTabs
                            period={period}
                            disabled={false}
                            yearlyDiscount={Math.round(yearlySavings / yearlyBase * 100)}
                            fiveYearDiscount={Math.round(fiveYearSavings / fiveYearBase * 100)}
                            onChange={setPeriod}
                        />
                        <div className="relative z-40 mt-4 flex justify-center">
                            <PricingCurrencyPicker
                                currency={currency}
                                disabled={false}
                                placement="below"
                                onChange={setCurrency}
                            />
                        </div>
                    </div>
                </header>
                <div id="plans" className="scroll-mt-18 border-y border-dashed">
                    <div className="mx-auto grid w-full min-w-0 max-w-[calc(100%-2rem)] grid-cols-1 border-x border-dashed md:max-w-[calc(100%-8rem)] md:grid-cols-3 xl:max-w-240 2xl:max-w-292 3xl:max-w-312">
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
                <div aria-hidden="true" className="mx-auto w-full max-w-[calc(100%-2rem)] grow basis-4 border-x border-dashed md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312" />
            </section>
        </MotionConfig>
    )
}
