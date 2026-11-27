"use client"

import { useEffect, useState } from "react"
import { manageBilling, readBilling, setLocalBillingAccess } from "@/actions/billing"
import { Spinner } from "@/components/ui/spinner"
import type { BillingSummary } from "../../../convex/lib/billing"

export function useBillingSummary(initial: BillingSummary) {
    const [billing, setBilling] = useState(initial)
    useEffect(() => {
        let stopped = false
        let timer: ReturnType<typeof setTimeout>
        async function update() {
            try {
                const value = await readBilling()
                if (value && !stopped) setBilling(value)
            } catch {
                /* Keep the last confirmed state while offline. */
            }
            if (!stopped) timer = setTimeout(update, 15_000)
        }
        void update()
        return () => {
            stopped = true
            clearTimeout(timer)
        }
    }, [])
    return [billing, setBilling] as const
}

export function LocalBillingSwitch({
    billing,
    onChange,
}: {
    billing: BillingSummary
    onChange: (billing: BillingSummary) => void
}) {
    const [pending, setPending] = useState(false)
    const [error, setError] = useState("")
    async function change(paid: boolean | null) {
        if (pending) return
        setPending(true)
        setError("")
        try {
            const result = await setLocalBillingAccess(paid)
            if (result.billing) onChange(result.billing)
            else setError(result.error ?? "Unable to change access.")
        } catch {
            setError("Unable to change access. Please try again.")
        }
        setPending(false)
    }
    return (
        <span className="ml-auto flex flex-wrap items-center gap-2">
            <span
                role="group"
                aria-label="Account access"
                className="inline-flex rounded-lg border border-border bg-muted p-0.5"
            >
                {[
                    { label: "Not paid", paid: false },
                    { label: "Paid", paid: true },
                ].map((option) => (
                    <button
                        type="button"
                        key={option.label}
                        aria-pressed={billing.hasAccess === option.paid}
                        disabled={pending}
                        onClick={() => change(option.paid)}
                        className="cursor-pointer rounded-md px-2.5 py-1 text-[11px] text-muted-foreground
                                   disabled:opacity-50 aria-pressed:bg-card aria-pressed:text-foreground
                                   aria-pressed:shadow-sm"
                    >
                        {option.label}
                    </button>
                ))}
            </span>
            {billing.devAccessOverride !== undefined && (
                <button
                    type="button"
                    disabled={pending}
                    onClick={() => change(null)}
                    className="cursor-pointer text-[10px] text-muted-foreground hover:text-foreground"
                >
                    Use subscription
                </button>
            )}
            {error && (
                <span role="alert" className="text-destructive">
                    {error}
                </span>
            )}
        </span>
    )
}

export function ManageBillingButton() {
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState("")
    async function open() {
        if (loading) return
        setLoading(true)
        setError("")
        try {
            const result = await manageBilling()
            if (result.url) {
                window.location.assign(result.url)
                return
            }
            setError(result.error ?? "Unable to open billing settings.")
        } catch {
            setError("Unable to open billing settings. Please try again.")
        }
        setLoading(false)
    }
    return (
        <span>
            <button
                type="button"
                disabled={loading}
                aria-busy={loading || undefined}
                onClick={open}
                className="relative cursor-pointer text-xs text-primary disabled:opacity-50"
            >
                <span className={loading ? "opacity-0" : undefined}>Manage billing</span>
                {loading && <Spinner aria-hidden="true" className="absolute inset-0 m-auto" />}
            </button>
            {error && (
                <span role="alert" className="ml-2 text-xs text-destructive">
                    {error}
                </span>
            )}
        </span>
    )
}
