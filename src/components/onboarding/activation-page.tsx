"use client"

import { motion, MotionConfig, useReducedMotion } from "motion/react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState, useTransition } from "react"

import { startCheckout, startFreeTestCheckout } from "@/actions/billing"
import HalftoneBackground from "@/components/auth/halftone-background"
import CalTrigger from "@/components/common/cal-trigger"
import { Button } from "@/components/ui/button"
import {
    corePlanPrices,
    formatPrice,
    type DisplayCurrency,
} from "@/lib/activation-currency"
import { marketingHref } from "@/lib/site-urls"
import { cn } from "@/lib/utils"

import type { CoreBillingPeriod } from "../../../convex/lib/billing"
import { paidCheckoutTestAmount } from "../../../convex/lib/paidCheckoutTest"
import { TRIAL_DAYS } from "../../../convex/lib/plans"
import { coreTermTotal, type RegionalPricing } from "../../../convex/lib/regionalPricing"

import { ActivationPlanCard, MoneyTicker } from "./activation-plan-card"
import { activationPlans, type ActivationPlan } from "./activation-plans"
import { BusinessOnboardingHeader } from "./business-onboarding-header"
import { PricingBillingTabs } from "./pricing-billing-tabs"
import { PricingCurrencyPicker } from "./pricing-currency-picker"

type Props = {
    userId: string
    email: string
    image?: string | null
    pricing: RegionalPricing & { paidTest: boolean }
    initialCurrency: DisplayCurrency
    workspaceStatus?: "active" | "trialing" | "trial_expired" | "past_due"
    canStartFreeCheckout: boolean
}

export default function ActivationPage({
    userId,
    email,
    image,
    pricing,
    initialCurrency,
    workspaceStatus,
    canStartFreeCheckout,
}: Props) {
    const router = useRouter()
    const reduced = useReducedMotion()
    const [currency, setCurrency] = useState(initialCurrency)
    const [period, setPeriod] = useState<CoreBillingPeriod>("annual")
    const [loading, setLoading] = useState<"core" | "test" | null>(null)
    const [openingTrial, startNavigation] = useTransition()
    const [notice, setNotice] = useState<{ kind: "core" | "test"; message: string } | null>(null)

    const busy = Boolean(loading) || openingTrial
    const prices = corePlanPrices[currency]
    const total = coreTermTotal(prices, period)

    const periodLabel = {
        monthly: "month",
        annual: "year",
        "five-year": "5 years",
    }[period]

    const fiveYearSavings = prices.monthlyPrice * 60 - coreTermTotal(prices, "five-year")
    const annualSavings = prices.monthlyPrice * 12 - prices.annualTotal

    const supported = currency === "USD" || currency === "GHS"
    const momoUnavailable = currency === "GHS" && pricing.region !== "ghana"
        ? "MoMo is available in Ghana. Select USD for card checkout."
        : null
    const checkoutIssue = supported
        ? pricing.issue || momoUnavailable
        : "Switch to USD to pay by card."

    const rateNote = period === "annual"
        ? `${formatPrice(prices.annualMonthlyPrice, currency)}/month, billed yearly.`
        : "Billed monthly."

    const coreDetails = checkoutIssue ?? (
        pricing.paidTest
            ? "One-time payment for 24 hours of test access."
            : period === "five-year"
                ? "Paid once for five years"
                : currency === "GHS"
                    ? "One-time MoMo payment"
                    : rateNote
    )

    useEffect(() => {
        function restore(event: PageTransitionEvent) {
            if (event.persisted) setLoading(null)
        }

        window.addEventListener("pageshow", restore)
        return () => window.removeEventListener("pageshow", restore)
    }, [])

    async function checkout(kind: "core" | "test") {
        if (busy || (kind === "core" && (!supported || checkoutIssue))) return

        setNotice(null)
        setLoading(kind)

        try {
            const result = kind === "test"
                ? await startFreeTestCheckout()
                : await startCheckout(
                    pricing.paidTest ? "monthly" : period,
                    pricing.paidTest,
                    currency === "GHS" ? "GHS" : "USD",
                )

            if ("error" in result) {
                setNotice({ kind, message: result.error })
                setLoading(null)
            } else {
                window.location.assign(result.url)
            }
        } catch {
            setNotice({ kind, message: "We couldn’t open checkout. Please try again." })
            setLoading(null)
        }
    }

    function renderPlan(plan: ActivationPlan, index: number) {
        function action(
            label: string,
            onClick: () => void,
            loading = false,
            disabled = false,
        ) {
            return (
                <Button
                    variant={plan.id === "core" ? "default" : "secondary"}
                    loading={loading}
                    disabled={busy || disabled}
                    onClick={onClick}
                    className={cn(
                        "h-9 w-full",
                        plan.id === "enterprise" && "hover:bg-secondary dark:bg-white dark:text-black dark:hover:bg-white/90",
                    )}
                >
                    <span className="relative block overflow-hidden">
                        <span
                            className={
                                "block transition-transform duration-300 ease-out"
                                + " motion-safe:group-hover/button:-translate-y-full"
                                + " motion-safe:group-focus-visible/button:-translate-y-full"
                            }
                        >
                            {label}
                        </span>
                        <span
                            aria-hidden="true"
                            className={
                                "absolute inset-0 translate-y-full transition-transform duration-300 ease-out"
                                + " motion-safe:group-hover/button:translate-y-0"
                                + " motion-safe:group-focus-visible/button:translate-y-0"
                            }
                        >
                            {label}
                        </span>
                    </span>
                </Button>
            )
        }

        switch (plan.id) {
            case "trial": {
                const trialActionLabel = !workspaceStatus
                    ? "Start free trial now"
                    : workspaceStatus === "trialing"
                        ? "Continue trial"
                        : "Open workspace"
                const promo = !workspaceStatus || workspaceStatus === "trialing"
                    ? { label: `${TRIAL_DAYS} days to explore Culio`, note: "No card required" }
                    : undefined
                const details = workspaceStatus === "trial_expired"
                    ? "Your workspace has used its free trial."
                    : undefined

                return (
                    <ActivationPlanCard
                        key={plan.id}
                        plan={plan}
                        index={index}
                        price={<MoneyTicker amount={0} currency={currency} />}
                        suffix={`/ ${TRIAL_DAYS} days`}
                        promo={promo}
                        details={details}
                        action={action(
                            trialActionLabel,
                            () => {
                                setNotice(null)
                                startNavigation(() => router.push("/dashboard"))
                            },
                            openingTrial,
                        )}
                    />
                )
            }
            case "core": {
                const coreActionLabel = pricing.paidTest && supported
                    ? "Open test checkout"
                    : currency === "GHS"
                        ? "Pay with MoMo"
                        : "Continue with core"
                const promo = pricing.paidTest
                    ? undefined
                    : {
                        label: period === "five-year"
                            ? `Save ${formatPrice(fiveYearSavings, currency)} over five years`
                            : `Save ${formatPrice(annualSavings, currency)} with yearly billing`,
                        note: coreDetails,
                    }

                return (
                    <ActivationPlanCard
                        key={plan.id}
                        plan={plan}
                        index={index}
                        price={
                            <MoneyTicker
                                amount={pricing.paidTest ? paidCheckoutTestAmount : total}
                                currency={currency}
                            />
                        }
                        suffix={pricing.paidTest ? undefined : `/${periodLabel}`}
                        promo={promo}
                        details={pricing.paidTest ? coreDetails : undefined}
                        action={
                            <>
                                {action(
                                    coreActionLabel,
                                    () => checkout("core"),
                                    loading === "core",
                                    Boolean(checkoutIssue),
                                )}
                                {notice?.kind === "core" && (
                                    <p role="alert" className="mt-2 text-sm text-destructive">
                                        {notice.message}
                                    </p>
                                )}
                            </>
                        }
                    />
                )
            }
            case "enterprise":
                return (
                    <ActivationPlanCard
                        key={plan.id}
                        plan={plan}
                        index={index}
                        price="Custom"
                        action={
                            <CalTrigger>
                                {action("Contact sales", () => setNotice(null))}
                            </CalTrigger>
                        }
                    />
                )
        }
    }

    return (
        <MotionConfig reducedMotion="user">
            <div className="flex min-h-dvh flex-col bg-background text-foreground">
                <BusinessOnboardingHeader userId={userId} email={email} image={image} step="complete" navigationDisabled={busy} />
                <main aria-labelledby="pricing-title" className="relative isolate flex flex-1 flex-col">
                    <HalftoneBackground subtle />
                    <div
                        aria-hidden="true"
                        className="mx-auto w-full max-w-240 grow border-x border-dashed"
                    />
                    <header className="mx-auto w-full max-w-240 border-x border-dashed px-6 pt-20 pb-8 text-center">
                        <div
                            className="relative isolate mx-auto w-fit max-w-full before:pointer-events-none
                                       before:absolute before:-inset-3 before:-z-10 before:rounded-2xl
                                       before:bg-background before:shadow-[0_0_1rem_1rem_var(--background)]"
                        >
                            <motion.h1
                                id="pricing-title"
                                initial={reduced ? false : { opacity: 0, y: 12, filter: "blur(8px)" }}
                                whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                                viewport={{ once: true }}
                                transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                                className="text-4xl font-medium tracking-tight text-balance"
                            >
                                Choose your plan
                            </motion.h1>
                            <motion.p
                                initial={reduced ? false : { opacity: 0, y: 12 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true }}
                                transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
                                className="mx-auto mt-2 max-w-sm text-sm md:text-base text-pretty text-muted-foreground"
                            >
                                Try your agent for {TRIAL_DAYS} days or go live with Core.
                            </motion.p>
                            {!pricing.paidTest && (
                                <PricingBillingTabs
                                    period={period}
                                    disabled={busy}
                                    yearlyDiscount={Math.round(annualSavings / (12 * prices.monthlyPrice) * 100)}
                                    fiveYearDiscount={Math.round(fiveYearSavings / (60 * prices.monthlyPrice) * 100)}
                                    onChange={value => {
                                        setPeriod(value)
                                        setNotice(null)
                                    }}
                                />
                            )}
                        </div>
                    </header>
                    <div className="border-y border-dashed">
                        <div className="mx-auto grid w-full min-w-0 max-w-240 grid-cols-1 border-x border-dashed md:grid-cols-3">
                            {activationPlans.map(renderPlan)}
                        </div>
                    </div>
                    {canStartFreeCheckout && !pricing.paidTest && (
                        <div
                            className={
                                "mx-auto flex w-full max-w-240 flex-wrap items-center justify-between gap-3"
                                + " border-x border-b border-dashed bg-background px-6 py-4"
                            }
                        >
                            <p className="text-sm text-muted-foreground">
                                Private checkout test · 24 hours of Pro access
                            </p>
                            <Button
                                disabled={busy}
                                loading={loading === "test"}
                                onClick={() => checkout("test")}
                            >
                                Run free checkout
                            </Button>
                            {notice?.kind === "test" && (
                                <p role="alert" className="w-full text-sm text-destructive">
                                    {notice.message}
                                </p>
                            )}
                        </div>
                    )}
                    <div className="relative z-30 border-b border-dashed border-border">
                        <div className="mx-auto flex w-full max-w-240 items-center justify-center border-x border-dashed px-5 py-2.5">
                            <PricingCurrencyPicker
                                currency={currency}
                                disabled={busy}
                                onChange={value => {
                                    setCurrency(value)
                                    setNotice(null)
                                }}
                            />
                        </div>
                    </div>
                    <div
                        aria-hidden="true"
                        className="mx-auto w-full max-w-240 grow border-x border-dashed md:basis-4"
                    />
                </main>
                <footer
                    className={
                        "mx-auto flex w-full max-w-240 flex-wrap items-center justify-center gap-x-5 gap-y-2"
                        + " border-x border-dashed px-5 py-5 text-center text-sm text-muted-foreground"
                    }
                >
                    <span>© {new Date().getFullYear()} Culio</span>
                    <Link
                        href={marketingHref("/legal/terms")}
                        className="hover:text-foreground focus-visible:text-foreground"
                    >
                        Terms of Service
                    </Link>
                    <Link
                        href={marketingHref("/legal/privacy")}
                        className="hover:text-foreground focus-visible:text-foreground"
                    >
                        Privacy Policy
                    </Link>
                </footer>
            </div>
        </MotionConfig>
    )
}
