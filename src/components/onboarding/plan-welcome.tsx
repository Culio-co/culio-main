"use client"

import { useState } from "react"
import { IconCheck } from "@tabler/icons-react"
import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "@/components/ui/dialog"

export default function PlanWelcome({
    freeTest,
    paidTest,
}: {
    freeTest: boolean
    paidTest: boolean
}) {
    const [open, setOpen] = useState(true)

    function close() {
        setOpen(false)
        const url = new URL(window.location.href)
        url.searchParams.delete("welcome")
        window.history.replaceState(null, "", url.pathname + url.search + url.hash)
    }

    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                if (!nextOpen) close()
            }}
        >
            <DialogContent
                showCloseButton={false}
                className="max-w-[calc(100%-2rem)] gap-0 rounded-[22px] border border-border bg-card p-7 text-center
                           ring-0 sm:max-w-[365px]"
            >
                <span
                    aria-hidden="true"
                    className="mx-auto mb-4 flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary"
                >
                    <IconCheck size={23} stroke={2} />
                </span>
                <DialogTitle className="text-xl font-semibold tracking-tight text-foreground">
                    Welcome to the Pro plan
                </DialogTitle>
                <DialogDescription className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    {paidTest
                        ? "Your test payment is confirmed. You have 24 hours of Pro access."
                        : freeTest
                          ? "Your free checkout is complete. You have 24 hours of Pro access to test your workspace."
                          : "Your payment is confirmed. You can now set up your agent from the dashboard."}
                </DialogDescription>
                <DialogClose
                    render={
                        <Button
                            type="button"
                            variant="bevel"
                            className="mt-6 h-10 w-full rounded-xl! text-xs"
                        />
                    }
                >
                    Continue
                </DialogClose>
            </DialogContent>
        </Dialog>
    )
}
