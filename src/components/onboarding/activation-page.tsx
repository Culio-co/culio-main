"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { marketingHref } from "@/lib/site-urls"
import Image from "next/image"
import { IconCheck, IconX } from "@tabler/icons-react"
import { Button } from "@/components/ui/button"
import CalTrigger from "@/components/common/cal-trigger"
import { startCheckout, startFreeTestCheckout } from "@/app/activate/actions"
import { paidCheckoutTestAmount } from "../../../convex/lib/paidCheckoutTest"

import type { RegionalPricing } from "../../../convex/lib/regionalPricing"
const included = ["Activate your AI agent", "Connect customer channels", "Build workflows and integrations", "Manage your business knowledge"]

export default function ActivationPage({ pricing, canStartFreeCheckout }: { pricing: RegionalPricing & { paidTest: boolean }; canStartFreeCheckout: boolean }) {
    const { monthlyPrice, annualTotal, paidTest } = pricing
    const annualSaving = monthlyPrice * 12 - annualTotal
    const symbol = pricing.currency === "GHS" ? "GH₵" : "$"
    const prepaid = pricing.currency === "GHS"
    const money = (amount: number) => `${symbol}${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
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
            const result = kind === "free" ? await startFreeTestCheckout() : await startCheckout(billing, paidTest)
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

    return <main className="flex min-h-dvh flex-col bg-[#faf9f7] text-[#202020]">
        <header className="flex shrink-0 items-center justify-between px-6 py-5 sm:px-10">
            <Link href="/dashboard" aria-label="Culio dashboard" className="flex items-center gap-1.5"><Image src="/assets/culio-logo-icon.svg" width={28} height={28} alt="" priority /><span className="text-xl font-semibold tracking-[-0.8px]">Culio</span></Link>
        </header>

        <section aria-label="Culio subscription plans" className="flex flex-1 items-center justify-center px-4 py-6 sm:px-6">
            <div className="relative w-full max-w-[820px] rounded-[28px] border border-[#e7e3dc] bg-[#f0eeea] p-1.5 shadow-[0_16px_50px_-24px_rgba(47,36,20,0.2)]">
                <div className="rounded-[23px] border border-white bg-white p-5 sm:p-7">
                    <Link href="/dashboard" aria-label="Close payment and open dashboard" title="Back to dashboard" className="absolute right-5 top-5 flex size-8 items-center justify-center rounded-full border border-[#ece9e4] bg-white text-[#999] transition-colors hover:border-[#ccc] hover:text-[#222] focus-visible:outline-2 focus-visible:outline-[#ff7633]"><IconX size={16} /></Link>

                    {paidTest ? (
                        <p className="mb-7 mt-10 text-center text-xs font-medium text-[#777] sm:mt-2">Live payment test</p>
                    ) : <div role="group" aria-label="Billing frequency" className="mx-auto mb-7 mt-10 grid w-full max-w-[290px] grid-cols-2 gap-1 rounded-xl bg-[#f4f3f1] p-1 sm:mt-2">
                        <button type="button" aria-pressed={!annual} onClick={() => { setBilling("monthly"); setNotice("") }} className={`min-h-9 cursor-pointer rounded-[9px] px-2 text-xs transition-all focus-visible:outline-2 focus-visible:outline-[#ff7633] ${!annual ? "bg-white text-[#222] shadow-sm" : "text-[#999] hover:text-[#555]"}`}>Monthly</button>
                        <button type="button" aria-pressed={annual} onClick={() => { setBilling("annual"); setNotice("") }} className={`flex min-h-9 cursor-pointer items-center justify-center gap-2 rounded-[9px] px-2 text-xs transition-all focus-visible:outline-2 focus-visible:outline-[#ff7633] ${annual ? "bg-white text-[#222] shadow-sm" : "text-[#999] hover:text-[#555]"}`}>Annually<span className="rounded bg-[#fff0e4] px-1.5 py-0.5 text-[9px] font-medium text-[#e86d2b]">−20%+</span></button>
                    </div>}
                    <div className="grid gap-4 md:grid-cols-2">
                    <article className="flex flex-col rounded-[18px] border border-[#f3d6c4] bg-[#fffcfa] p-5 sm:p-6">
                    <h1 className="text-xl font-semibold tracking-[-0.6px]">Culio</h1>
                    <p className="mt-1 text-xs leading-5 text-[#999]">Everything you need to put your agent to work.</p>
                    {paidTest ? (
                        <div className="mt-7">
                            <p className="text-[48px] font-medium leading-none tracking-[-2px] tabular-nums">{money(paidCheckoutTestAmount)}</p>
                            <p className="mt-3 text-xs text-[#888]">One-time {prepaid ? "MoMo" : "card"} payment for 24 hours of Pro access.</p>
                        </div>
                    ) : <div aria-live="polite" aria-atomic="true" className="mt-7">
                        <div className="flex items-baseline gap-1.5"><span className="text-[48px] font-medium leading-none tracking-[-2px] tabular-nums">{money(price)}</span><span className="text-xs text-[#999]">{pricing.currency} / month</span></div>
                        <p className="mt-3 text-xs text-[#888]">{prepaid ? `${money(annual ? annualTotal : monthlyPrice)} paid once for ${annual ? "one year" : "one month"}` : annual ? `${money(annualTotal)} billed annually` : `${money(monthlyPrice)} billed monthly`}</p>
                        {prepaid && <p className="mt-2 text-[11px] text-[#999]">One-time MoMo payment · No automatic renewal.</p>}
                        <p className={`mt-2 min-h-4 text-[11px] ${annual ? "text-[#e5753a]" : "text-[#aaa]"}`}>{annual ? <>Save {money(annualSaving)} per year <span className="ml-1 text-[#bbb] line-through">{money(monthlyPrice)}/mo</span></> : "Choose annual billing to save 20%."}</p>
                    </div>}

                    <div className="my-6 border-t border-dashed border-[#e9e6e0]" />
                    <p className="mb-3 text-[10px] font-medium uppercase tracking-[0.12em] text-[#aaa]">Included in your plan</p>
                    <ul className="mb-7 space-y-3">{included.map(item => <li key={item} className="flex items-start gap-2 text-xs leading-5 text-[#666]"><IconCheck size={14} stroke={1.8} className="mt-0.5 shrink-0 text-[#ff7633]" />{item}</li>)}</ul>

                    <Button type="button" variant="bevel" loading={loading === "paid"} disabled={loading !== null} onClick={() => checkout("paid")} className="mt-auto h-11 w-full rounded-xl! text-xs">{paidTest ? `Pay ${money(paidCheckoutTestAmount)} ${prepaid ? "with MoMo" : "by card"}` : prepaid ? "Pay with MoMo" : "Get started"}</Button>
                    </article>
                    <article className="flex flex-col rounded-[18px] border border-[#e9e6e0] bg-[#fafaf9] p-5 sm:p-6">
                        <h2 className="text-xl font-semibold tracking-[-0.6px]">Enterprise</h2>
                        <p className="mt-1 text-xs leading-5 text-[#999]">For businesses with bigger or more specific needs.</p>
                        <div className="mt-7">
                            <p className="flex h-12 items-center text-[30px] font-medium leading-none tracking-[-1px]">Custom pricing</p>
                            <p className="mt-3 text-xs text-[#888]">Built around your business</p>
                            <p className="mt-2 min-h-4 text-[11px] text-[#aaa]">Let’s find the right fit together.</p>
                        </div>
                        <div className="my-6 border-t border-dashed border-[#e5e3df]" />
                        <p className="mb-3 text-[10px] font-medium uppercase tracking-[0.12em] text-[#aaa]">Designed for your team</p>
                        <ul className="mb-7 space-y-3">{["Everything in Culio", "A plan tailored to your business", "Custom integration requirements", "Plan your rollout with our team"].map(item => <li key={item} className="flex items-start gap-2 text-xs leading-5 text-[#666]"><IconCheck size={14} stroke={1.8} className="mt-0.5 shrink-0 text-[#999]" />{item}</li>)}</ul>
                        <div className="mt-auto"><CalTrigger><Button type="button" variant="secondary" className="h-11 w-full rounded-xl border-[#dedbd5] bg-white text-xs text-[#333] shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:bg-[#f4f3f1]">Book a call</Button></CalTrigger></div>
                    </article>
                    </div>
                    {canStartFreeCheckout && !paidTest && (
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f3d6c4] bg-[#fffcfa] p-4">
                            <div>
                                <p className="text-sm font-medium">Free checkout test</p>
                                <p className="mt-1 text-xs text-[#777]">Complete a {money(0)} checkout to try Pro for 24 hours.</p>
                            </div>
                            <Button type="button" variant="bevel" loading={loading === "free"} disabled={loading !== null} onClick={() => checkout("free")} className="h-9 rounded-lg! text-xs">Run free checkout</Button>
                        </div>
                    )}
                    {notice && <p role="alert" className="mt-3 text-center text-[11px] leading-relaxed text-red-600">{notice}</p>}
                </div>
            </div>
        </section>

        <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-6 pb-5 text-[10px] text-[#aaa]"><span>© {new Date().getFullYear()} Culio</span><Link href={marketingHref("/terms")} className="hover:text-[#666]">Terms of Service</Link><Link href={marketingHref("/privacy")} className="hover:text-[#666]">Privacy Policy</Link></footer>
    </main>
}
