"use client"

import Image from "next/image"
import Link from "next/link"
import { useState } from "react"

import { ProfileAvatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { authClient } from "@/lib/auth-client"
import { marketingHref } from "@/lib/site-urls"
import { cn } from "@/lib/utils"

const steps = [
    [1, "Business Details"],
    [2, "Contact & Industry"],
    [3, "Social Profiles"],
    [4, "Configure Your Agent"],
] as const

export type OnboardingStep = (typeof steps)[number][0]

export function BusinessOnboardingHeader({
    userId,
    email,
    image,
    step,
    navigationDisabled,
    onNavigate,
}: {
    userId: string
    email: string
    image?: string | null
    step: OnboardingStep | "complete"
    navigationDisabled?: boolean
    onNavigate?: (step: OnboardingStep) => void
}) {
    const complete = step === "complete"
    const [switching, setSwitching] = useState(false)
    const [switchError, setSwitchError] = useState(false)

    async function switchAccount() {
        setSwitching(true)
        setSwitchError(false)
        try {
            const result = await authClient.signOut()
            if (result.error) throw new Error("Sign-out failed")
            window.location.replace("/sign-in")
        } catch {
            setSwitchError(true)
            setSwitching(false)
        }
    }

    return (
        <header
            className={cn(
                "inset-x-0 top-0 z-40 grid h-14 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]",
                "items-center px-4 sm:px-7",
                complete ? "sticky bg-background" : "absolute",
            )}
        >
            {complete && (
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 -z-10 mx-auto max-w-240 border-x border-dashed border-border"
                />
            )}
            <Link
                href={marketingHref("/")}
                aria-label="Culio home"
                className="inline-flex items-center justify-self-start rounded-md focus-visible:outline-2 focus-visible:outline-primary"
            >
                <Image
                    src="/assets/culio-wordmark.svg"
                    className="h-8 w-auto"
                    width={90}
                    height={32}
                    alt=""
                    priority
                />
            </Link>

            {!complete && (
                <nav
                    aria-label={`Onboarding steps, step ${step} of ${steps.length}`}
                    className="col-start-2 row-start-1 flex items-center gap-1"
                >
                    {steps.map(([number, label]) => {
                        const isCurrent = number === step
                        const canGoBack = number < step && !navigationDisabled

                        return (
                            <Tooltip key={number}>
                                <TooltipTrigger
                                    delay={150}
                                    render={canGoBack ? (
                                        <Link
                                            href={`/onboarding?step=${number}`}
                                            onClick={(event) => {
                                                if (!onNavigate) return
                                                event.preventDefault()
                                                onNavigate(number)
                                            }}
                                        />
                                    ) : (
                                        <span
                                            role="img"
                                            tabIndex={0}
                                            aria-current={isCurrent ? "step" : undefined}
                                        />
                                    )}
                                    aria-label={`${canGoBack ? "Back to step" : "Step"} ${number}: ${label}`}
                                    className={cn(
                                        "group flex h-8 items-center justify-center rounded-md",
                                        "focus-visible:outline-2 focus-visible:outline-primary",
                                        isCurrent ? "w-8" : "w-2",
                                    )}
                                >
                                    <span
                                        className={cn(
                                            "h-2 w-full rounded-full transition-colors",
                                            number <= step ? "bg-primary" : "bg-border",
                                            canGoBack && "group-hover:bg-primary/85",
                                        )}
                                    />
                                </TooltipTrigger>
                                <TooltipContent side="bottom" className="rounded-lg">
                                    Step {number}: {label}
                                </TooltipContent>
                            </Tooltip>
                        )
                    })}
                </nav>
            )}

            <div className="col-start-3 row-start-1 flex items-center justify-self-end gap-2 sm:gap-3">
                <Popover>
                    <PopoverTrigger
                        aria-label="Account"
                        className="rounded-lg focus-visible:outline-2 focus-visible:outline-primary"
                    >
                        <ProfileAvatar
                            seed={userId}
                            src={image}
                            className="rounded-lg after:hidden"
                            aria-hidden="true"
                        />
                    </PopoverTrigger>
                    <PopoverContent align="end" className="max-w-[calc(100vw-2rem)] rounded-xl p-3">
                        <PopoverTitle>Signed in as</PopoverTitle>
                        <PopoverDescription className="break-all">{email}</PopoverDescription>
                        <Button size="sm" variant="outline" loading={switching} disabled={navigationDisabled || switching} onClick={switchAccount}>
                            Switch account
                        </Button>
                        {switchError && <p role="alert" className="text-destructive">Couldn’t switch accounts. Try again.</p>}
                    </PopoverContent>
                </Popover>
            </div>
        </header>
    )
}
