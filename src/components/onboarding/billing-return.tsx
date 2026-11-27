"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { readCheckoutConfirmation } from "@/actions/billing"

export default function BillingReturn({ reference }: { reference: string }) {
    const router = useRouter()
    const [waiting, setWaiting] = useState(true)
    useEffect(() => {
        let stopped = false
        let timer: ReturnType<typeof setTimeout>
        let attempts = 0
        async function refresh() {
            try {
                const confirmed = await readCheckoutConfirmation(reference)
                if (stopped) return
                if (confirmed) {
                    router.replace(`/dashboard?welcome=${reference}`)
                    return
                }
            } catch {
                /* The next poll retries temporary connection failures. */
            }
            if (stopped) return
            if (++attempts >= 20) {
                setWaiting(false)
                return
            }
            timer = setTimeout(refresh, 3000)
        }
        void refresh()
        return () => {
            stopped = true
            clearTimeout(timer)
        }
    }, [reference, router])

    return (
        <main className="flex min-h-dvh items-center justify-center bg-surface px-6 text-center">
            <section className="max-w-sm rounded-3xl border border-border bg-card p-8">
                <h1 className="text-xl font-medium">
                    {waiting
                        ? "Confirming your checkout…"
                        : "We’re still waiting for confirmation"}
                </h1>
                <p role="status" className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    Your plan updates automatically once Bachs confirms your checkout.
                </p>
                <Link href="/dashboard" className="mt-6 inline-block text-sm text-primary">
                    Open dashboard
                </Link>
            </section>
        </main>
    )
}
