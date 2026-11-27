"use client"

import { cn } from "@/lib/utils"
import { useEffect, useState } from "react"
import Link from "next/link"
import { marketingHref } from "@/lib/site-urls"
import Image from "next/image"
import { IconCheck, IconX } from "@tabler/icons-react"
import { Button } from "@/components/ui/button"
import CalTrigger from "@/components/common/cal-trigger"
import { startCheckout, startFreeTestCheckout } from "@/actions/billing"
import { paidCheckoutTestAmount } from "../../../convex/lib/paidCheckoutTest"

import type { RegionalPricing } from "../../../convex/lib/regionalPricing"
const included = [
    "Activate your AI agent",
    "Connect customer channels",
    "Build workflows and integrations",
    "Manage your business knowledge",
]

export default function ActivationPage({
    pricing,
    canStartFreeCheckout,
}: {
    pricing: RegionalPricing & { paidTest: boolean }
    canStartFreeCheckout: boolean
}) {
    const { monthlyPrice, annualTotal, paidTest } = pricing
    const annualSaving = monthlyPrice * 12 - annualTotal
    const symbol = pricing.currency === "GHS" ? "GH₵" : "$"
    const prepaid = pricing.currency === "GHS"
    const money = (amount: number) =>
        `${symbol}${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
    const [billing, setBilling] = useState<"annual" | "monthly">("annual")
    const [notice, setNotice] = useState("")
    const [loading, setLoading] = useState<"paid" | "free" | null>(null)
    const annual = billing === "annual"
    const price = annual ? annualTotal / 12 : monthlyPrice

    useEffect(() => {
        function restoreCheckoutButton(event: PageTransitionEvent) {
            if (event.persisted) setLoading(null)
        }
        window.addEventListener("pageshow", restoreCheckoutButton)
        return () => window.removeEventListener("pageshow", restoreCheckoutButton)
    }, [])

    async function checkout(kind: "paid" | "free") {
        if (loading) return
        setLoading(kind)
        setNotice("")
        try {
            const result =
                kind === "free"
                    ? await startFreeTestCheckout()
                    : await startCheckout(billing, paidTest)
            if ("error" in result) {
                setNotice(result.error)
                setLoading(null)
                return
            }
            window.location.assign(result.url)
        } catch {
            setNotice("We couldn’t open checkout. Please try again.")
            setLoading(null)
        }
    }

    return (
        <main className="flex min-h-dvh flex-col bg-surface text-foreground">
            <header className="flex shrink-0 items-center justify-between px-6 py-5 sm:px-10">
                <Link
                    href="/dashboard"
                    aria-label="Culio dashboard"
                    className="flex items-center gap-1.5"
                >
                    <Image
                        src="/assets/culio-logo-icon.svg"
                        width={28}
                        height={28}
                        alt=""
                        priority
                    />
                    <span className="text-xl font-semibold tracking-[-0.8px]">Culio</span>
                </Link>
            </header>

            <section
                aria-label="Culio subscription plans"
                className="flex flex-1 items-center justify-center px-4 py-6 sm:px-6"
            >
                <div
                    className="relative w-full max-w-[820px] rounded-[28px] border border-border bg-muted p-1.5
                               shadow-[0_16px_50px_-24px] shadow-foreground/20"
                >
                    <div className="rounded-[23px] border border-card bg-card p-5 sm:p-7">
                        <Link
                            href="/dashboard"
                            aria-label="Close payment and open dashboard"
                            title="Back to dashboard"
                            className="absolute top-5 right-5 flex size-8 items-center justify-center rounded-full border
                                       border-border bg-card text-muted-foreground transition-colors
                                       hover:border-neutral hover:text-foreground focus-visible:outline-2
                                       focus-visible:outline-primary"
                        >
                            <IconX size={16} />
                        </Link>

                        {paidTest ? (
                            <p className="mt-10 mb-7 text-center text-xs font-medium text-muted-foreground sm:mt-2">
                                Live payment test
                            </p>
                        ) : (
                            <div
                                role="group"
                                aria-label="Billing frequency"
                                className="mx-auto mt-10 mb-7 grid w-full max-w-[290px] grid-cols-2 gap-1 rounded-xl
                                           bg-muted p-1 sm:mt-2"
                            >
                                <button
                                    type="button"
                                    aria-pressed={!annual}
                                    onClick={() => {
                                        setBilling("monthly")
                                        setNotice("")
                                    }}
                                    className="min-h-9 cursor-pointer rounded-[9px] px-2 text-xs text-muted-foreground
                                               transition-all hover:text-foreground focus-visible:outline-2
                                               focus-visible:outline-primary aria-pressed:bg-card
                                               aria-pressed:text-foreground aria-pressed:shadow-sm"
                                >
                                    Monthly
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={annual}
                                    onClick={() => {
                                        setBilling("annual")
                                        setNotice("")
                                    }}
                                    className="flex min-h-9 cursor-pointer items-center justify-center gap-2 rounded-[9px]
                                               px-2 text-xs text-muted-foreground transition-all
                                               hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary
                                               aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm"
                                >
                                    Annually
                                    <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[9px] font-medium text-primary">
                                        −20%+
                                    </span>
                                </button>
                            </div>
                        )}
                        <div className="grid gap-4 md:grid-cols-2">
                            <article className="flex flex-col rounded-[18px] border border-primary/25 bg-primary/2 p-5 sm:p-6">
                                <h1 className="text-xl font-semibold tracking-[-0.6px]">
                                    Culio
                                </h1>
                                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                                    Everything you need to put your agent to work.
                                </p>
                                {paidTest ? (
                                    <div className="mt-7">
                                        <p className="text-[48px] leading-none font-medium tracking-[-2px] tabular-nums">
                                            {money(paidCheckoutTestAmount)}
                                        </p>
                                        <p className="mt-3 text-xs text-muted-foreground">
                                            One-time {prepaid ? "MoMo" : "card"} payment for 24
                                            hours of Pro access.
                                        </p>
                                    </div>
                                ) : (
                                    <div aria-live="polite" aria-atomic="true" className="mt-7">
                                        <div className="flex items-baseline gap-1.5">
                                            <span className="text-[48px] leading-none font-medium tracking-[-2px] tabular-nums">
                                                {money(price)}
                                            </span>
                                            <span className="text-xs text-muted-foreground">
                                                {pricing.currency} / month
                                            </span>
                                        </div>
                                        <p className="mt-3 text-xs text-muted-foreground">
                                            {prepaid
                                                ? `${money(annual ? annualTotal : monthlyPrice)} paid once for ${annual ? "one year" : "one month"}`
                                                : annual
                                                  ? `${money(annualTotal)} billed annually`
                                                  : `${money(monthlyPrice)} billed monthly`}
                                        </p>
                                        {prepaid && (
                                            <p className="mt-2 text-[11px] text-muted-foreground">
                                                One-time MoMo payment · No automatic renewal.
                                            </p>
                                        )}
                                        <p
                                            className={cn(
                                                "mt-2 min-h-4 text-[11px]",
                                                annual
                                                    ? "text-primary"
                                                    : "text-muted-foreground",
                                            )}
                                        >
                                            {annual ? (
                                                <>
                                                    Save {money(annualSaving)} per year{" "}
                                                    <span className="ml-1 text-muted-foreground line-through">
                                                        {money(monthlyPrice)}/mo
                                                    </span>
                                                </>
                                            ) : (
                                                "Choose annual billing to save 20%."
                                            )}
                                        </p>
                                    </div>
                                )}

                                <div className="my-6 border-t border-dashed border-border" />
                                <p
                                    className="mb-3 text-[10px] font-medium tracking-[0.12em] text-muted-foreground
                                               uppercase"
                                >
                                    Included in your plan
                                </p>
                                <ul className="mb-7 space-y-3">
                                    {included.map((item) => (
                                        <li
                                            key={item}
                                            className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"
                                        >
                                            <IconCheck
                                                size={14}
                                                stroke={1.8}
                                                className="mt-0.5 shrink-0 text-primary"
                                            />
                                            {item}
                                        </li>
                                    ))}
                                </ul>

                                <Button
                                    type="button"
                                    variant="bevel"
                                    loading={loading === "paid"}
                                    disabled={loading !== null}
                                    onClick={() => checkout("paid")}
                                    className="mt-auto h-11 w-full rounded-xl! text-xs"
                                >
                                    {paidTest
                                        ? `Pay ${money(paidCheckoutTestAmount)} ${prepaid ? "with MoMo" : "by card"}`
                                        : prepaid
                                          ? "Pay with MoMo"
                                          : "Get started"}
                                </Button>
                            </article>
                            <article className="flex flex-col rounded-[18px] border border-border bg-surface p-5 sm:p-6">
                                <h2 className="text-xl font-semibold tracking-[-0.6px]">
                                    Enterprise
                                </h2>
                                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                                    For businesses with bigger or more specific needs.
                                </p>
                                <div className="mt-7">
                                    <p
                                        className="flex h-12 items-center text-[30px] leading-none font-medium
                                                   tracking-[-1px]"
                                    >
                                        Custom pricing
                                    </p>
                                    <p className="mt-3 text-xs text-muted-foreground">
                                        Built around your business
                                    </p>
                                    <p className="mt-2 min-h-4 text-[11px] text-muted-foreground">
                                        Let’s find the right fit together.
                                    </p>
                                </div>
                                <div className="my-6 border-t border-dashed border-border" />
                                <p
                                    className="mb-3 text-[10px] font-medium tracking-[0.12em] text-muted-foreground
                                               uppercase"
                                >
                                    Designed for your team
                                </p>
                                <ul className="mb-7 space-y-3">
                                    {[
                                        "Everything in Culio",
                                        "A plan tailored to your business",
                                        "Custom integration requirements",
                                        "Plan your rollout with our team",
                                    ].map((item) => (
                                        <li
                                            key={item}
                                            className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"
                                        >
                                            <IconCheck
                                                size={14}
                                                stroke={1.8}
                                                className="mt-0.5 shrink-0 text-muted-foreground"
                                            />
                                            {item}
                                        </li>
                                    ))}
                                </ul>
                                <div className="mt-auto">
                                    <CalTrigger>
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            className="h-11 w-full rounded-xl border-border bg-card text-xs text-foreground
                                                       shadow-xs shadow-foreground/4 hover:bg-muted"
                                        >
                                            Book a call
                                        </Button>
                                    </CalTrigger>
                                </div>
                            </article>
                        </div>
                        {canStartFreeCheckout && !paidTest && (
                            <div
                                className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border
                                           border-primary/25 bg-primary/2 p-4"
                            >
                                <div>
                                    <p className="text-sm font-medium">Free checkout test</p>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Complete a {money(0)} checkout to try Pro for 24 hours.
                                    </p>
                                </div>
                                <Button
                                    type="button"
                                    variant="bevel"
                                    loading={loading === "free"}
                                    disabled={loading !== null}
                                    onClick={() => checkout("free")}
                                    className="h-9 rounded-lg! text-xs"
                                >
                                    Run free checkout
                                </Button>
                            </div>
                        )}
                        {notice && (
                            <p
                                role="alert"
                                className="mt-3 text-center text-[11px] leading-relaxed text-destructive"
                            >
                                {notice}
                            </p>
                        )}
                    </div>
                </div>
            </section>

            <footer
                className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-6 pb-5 text-[10px]
                           text-muted-foreground"
            >
                <span>© {new Date().getFullYear()} Culio</span>
                <Link href={marketingHref("/terms")} className="hover:text-foreground">
                    Terms of Service
                </Link>
                <Link href={marketingHref("/privacy")} className="hover:text-foreground">
                    Privacy Policy
                </Link>
            </footer>
        </main>
    )
}
