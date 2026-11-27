import { useSyncExternalStore } from "react"

import { cn } from "@/lib/utils"

function getLocalGreeting() {
    const hour = new Date().getHours()
    if (hour < 12) return "Good Morning"
    if (hour < 16) return "Good Afternoon"
    return "Good Evening"
}

function subscribeToLocalTime(onChange: () => void) {
    const timer = window.setInterval(onChange, 60_000)
    return () => window.clearInterval(timer)
}

function PreviewBar({ className }: { className?: string }) {
    return (
        <div
            className={cn(
                "relative h-4 overflow-hidden rounded-full bg-muted",
                "after:absolute after:inset-0 motion-safe:after:animate-shimmer motion-reduce:after:hidden",
                "after:bg-linear-to-r after:from-transparent after:via-foreground/5 after:to-transparent",
                className,
            )}
        />
    )
}

function DashboardPlaceholder({ businessName }: { businessName: string }) {
    const displayName = businessName.trim()
    const greeting = useSyncExternalStore(subscribeToLocalTime, getLocalGreeting, () => null)

    return (
        <>
            <div className="flex w-1/3 max-w-56 shrink-0 flex-col border-r border-border bg-surface p-5 lg:p-6">
                <div className="flex items-center justify-between gap-4 text-sm md:text-base font-medium text-foreground">
                    <span className="min-w-0 truncate">
                        {displayName ? Array.from(displayName, (letter, index) => (
                            <span
                                key={`${index}-${letter}`}
                                className="inline-block whitespace-pre motion-safe:animate-in motion-safe:fade-in motion-safe:blur-in-xs motion-safe:duration-300"
                            >
                                {letter}
                            </span>
                        )) : "Acme Inc."}
                    </span>
                </div>
                <div className="mt-10 space-y-3">
                    <PreviewBar className="w-2/5" />
                    <PreviewBar className="w-3/5" />
                    <PreviewBar className="w-1/2" />
                    <PreviewBar className="w-5/12" />
                </div>
                <div className="mt-5 space-y-3 border-t border-border pt-5">
                    <PreviewBar className="w-1/2" />
                    <PreviewBar className="w-5/12" />
                    <PreviewBar className="w-3/5" />
                    <PreviewBar className="w-1/3" />
                </div>
                <div className="mt-auto border-t border-border pt-4">
                    <PreviewBar className="w-5/12" />
                </div>
            </div>
            <div className="min-w-0 flex-1 px-7 py-6">
                {/* <p className="min-h-lh text-sm text-foreground md:text-base">{greeting}</p> */}
                <PreviewBar className="mt-2 mb-4 h-7 rounded-xl" />
                <PreviewBar className="mt-2 mb-6 h-full rounded-xl opacity-50" />
            </div>
            <div className="pointer-events-none absolute inset-0 bg-linear-to-r from-transparent via-card/30 to-card" />
        </>
    )
}

export default function DashboardPreview({ businessName }: { businessName: string }) {
    return (
        <div
            aria-hidden="true"
            className="pointer-events-none fixed top-1/8 -right-1/16 bottom-1/16 left-5/12 hidden overflow-hidden
                       rounded-2xl border border-border bg-card text-card-foreground opacity-65 sm:flex"
        >
            <DashboardPlaceholder businessName={businessName} />
        </div>
    )
}
