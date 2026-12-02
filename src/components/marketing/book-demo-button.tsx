"use client"

import { useState } from "react"

import { openCulioSetupBookingWhenVisible } from "@/components/common/cal-trigger"
import { Button } from "@/components/ui/button"

/** Opens the setup-call calendar, the same flow as the home page's Book Demo button. */
export function BookDemoButton({ className, children = "Book a demo" }: { className?: string; children?: React.ReactNode }) {
    const [busy, setBusy] = useState(false)
    const [failed, setFailed] = useState(false)

    async function open() {
        if (busy) return
        setFailed(false)
        setBusy(true)
        try {
            await openCulioSetupBookingWhenVisible()
        } catch {
            setFailed(true)
        } finally {
            setBusy(false)
        }
    }

    return (
        <>
            <Button type="button" variant="secondary" aria-haspopup="dialog" loading={busy} onClick={open} className={className}>
                {children}
            </Button>
            {failed && (
                <p role="status" className="basis-full text-center text-sm text-destructive">
                    Couldn’t open the booking calendar. Please try again.
                </p>
            )}
        </>
    )
}
