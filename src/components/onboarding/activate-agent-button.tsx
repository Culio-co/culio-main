"use client"

import { useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { IconArrowsExchange, IconBrandWhatsapp, IconCheck } from "@tabler/icons-react"
import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import { openCulioSetupBooking } from "@/components/common/cal-trigger"

type ActivationButtonProps = {
    agentName: string
    hasPaidAccess: boolean
    className?: string
    label?: string
    variant?: "bevel" | "secondary"
}

export default function ActivateAgentButton({
    agentName,
    hasPaidAccess,
    className,
    label = "Activate agent",
    variant = "bevel",
}: ActivationButtonProps) {
    if (!hasPaidAccess) {
        return (
            <Button
                nativeButton={false}
                render={<Link href="/activate" />}
                variant={variant}
                className={className}
            >
                {label}
            </Button>
        )
    }
    return (
        <WhatsAppSetupButton
            agentName={agentName}
            className={className}
            label={label}
            variant={variant}
        />
    )
}

function WhatsAppSetupButton({
    agentName,
    className,
    label,
    variant,
}: Omit<ActivationButtonProps, "hasPaidAccess">) {
    const [open, setOpen] = useState(false)
    const [loading, setLoading] = useState(false)
    const [notice, setNotice] = useState("")
    const name = agentName.trim() || "your agent"

    async function bookSetup() {
        if (loading) return
        setLoading(true)
        setNotice("")
        try {
            setOpen(false)
            await openCulioSetupBooking()
        } catch {
            setOpen(true)
            setNotice("We couldn’t open the booking calendar. Please try again.")
        } finally {
            setLoading(false)
        }
    }

    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                setOpen(nextOpen)
                if (nextOpen) setNotice("")
            }}
        >
            <DialogTrigger render={<Button variant={variant} className={className} />}>
                {label}
            </DialogTrigger>
            <DialogContent
                showCloseButton={false}
                className="max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] gap-0 overflow-y-auto rounded-[22px] border
                           border-border bg-muted p-1 shadow-[0_20px_80px] ring-0 shadow-foreground/12
                           sm:max-w-[390px]"
            >
                <div className="rounded-[18px] border border-border bg-card px-6 pt-7 pb-6 shadow-sm shadow-foreground/4">
                    <div
                        aria-hidden="true"
                        className="mb-5 flex items-center justify-center gap-3"
                    >
                        <span
                            className="flex size-11 items-center justify-center rounded-[13px] border border-primary
                                       bg-primary inset-shadow-[0_1px_1px] inset-shadow-primary-foreground/80"
                        >
                            <Image
                                src="/assets/culio-logo-icon.svg"
                                alt=""
                                width={29}
                                height={29}
                                className="brightness-0 invert"
                            />
                        </span>
                        <IconArrowsExchange
                            size={19}
                            stroke={1.3}
                            className="text-muted-foreground"
                        />
                        <span
                            className="flex size-11 items-center justify-center rounded-[13px] border border-success
                                       bg-success text-primary-foreground inset-shadow-[0_1px_1px]
                                       inset-shadow-primary-foreground/70"
                        >
                            <IconBrandWhatsapp size={29} stroke={1.6} />
                        </span>
                    </div>
                    <DialogTitle className="text-center text-[18px] leading-snug font-medium tracking-[-0.5px] text-foreground">
                        Let us connect {name} to WhatsApp
                    </DialogTitle>
                    <DialogDescription className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">
                        Book a setup call with our team. We’ll help get {name} ready to automate
                        your business conversations and turn enquiries into customers.
                    </DialogDescription>
                    <div className="my-5 border-t border-dashed border-border" />
                    <p className="mb-3 text-xs font-medium text-foreground">
                        We’ll handle the setup with you
                    </p>
                    <ul className="space-y-3 text-xs leading-relaxed text-muted-foreground">
                        {[
                            "Help connect your WhatsApp Business account",
                            `Configure ${name} for your business`,
                            "Walk through your conversations before going live",
                        ].map((item) => (
                            <li key={item} className="flex items-start gap-2">
                                <IconCheck
                                    size={14}
                                    className="mt-0.5 shrink-0 text-muted-foreground"
                                    stroke={1.5}
                                />
                                {item}
                            </li>
                        ))}
                    </ul>
                    <div className="mt-5 flex items-start gap-2 rounded-xl border border-border bg-surface px-3 py-2.5">
                        <IconBrandWhatsapp
                            size={16}
                            className="mt-0.5 shrink-0 text-muted-foreground"
                        />
                        <p className="text-[11px] leading-relaxed text-muted-foreground">
                            Our team will guide you through the connection and what you’ll need
                            to get started.
                        </p>
                    </div>
                    {notice && (
                        <p
                            role="status"
                            className="mt-4 text-center text-xs leading-relaxed text-destructive"
                        >
                            {notice}
                        </p>
                    )}
                </div>
                <div className="flex items-center justify-between gap-3 px-3 py-3">
                    <DialogClose
                        className="flex cursor-pointer items-center gap-2 px-1 text-xs text-muted-foreground
                                   hover:text-foreground"
                    >
                        Cancel{" "}
                        <span className="rounded border border-border bg-card px-1 py-0.5 text-[9px]">
                            ESC
                        </span>
                    </DialogClose>
                    <Button
                        type="button"
                        variant="bevel"
                        loading={loading}
                        onClick={bookSetup}
                        className="h-9 rounded-[10px]! px-4 text-xs"
                    >
                        Book a setup call
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
