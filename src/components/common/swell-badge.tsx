import Link from "next/link";
import type { ComponentPropsWithoutRef } from "react";

import { cn } from "@/lib/utils";

const swell = "transition-all duration-[450ms] ease-[cubic-bezier(0.65,0,0.076,1)] motion-reduce:transition-none";

/** Pill link whose arrow mark swells and draws its shaft on hover. */
export function SwellBadge({ className, children, ...props }: ComponentPropsWithoutRef<typeof Link>) {
    return (
        <Link
            data-slot="swell-badge"
            className={cn(
                "group relative inline-flex cursor-pointer items-center gap-2.5 rounded-full border border-border bg-background py-1 pr-1 pl-3.5",
                "text-sm leading-none font-medium tracking-tight text-foreground outline-none select-none",
                "touch-manipulation [-webkit-tap-highlight-color:transparent]",
                "[--shaft:1] hover:[--shaft:0] focus-visible:[--shaft:0]",
                "transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96] active:duration-100 active:ease-out",
                "motion-reduce:transition-none motion-reduce:active:scale-100",
                "focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                className,
            )}
            {...props}
        >
            <span className="whitespace-nowrap">{children}</span>
            <span
                aria-hidden="true"
                className={cn(
                    "relative size-7 shrink-0 overflow-hidden rounded-full bg-foreground text-background",
                    swell,
                    "group-hover:w-15 group-hover:bg-primary group-hover:text-primary-foreground",
                    "group-focus-visible:w-15 group-focus-visible:bg-primary group-focus-visible:text-primary-foreground",
                )}
            >
                <span className={cn("absolute inset-y-0 right-0 flex w-7 items-center justify-center", swell, "group-hover:-translate-x-3.5 group-focus-visible:-translate-x-3.5")}>
                    <svg viewBox="0 0 8 8" fill="none" className="relative size-2.5 overflow-visible">
                        <path
                            d="M5.5 4H-2.5"
                            pathLength={1}
                            stroke="currentColor"
                            strokeWidth="1.1"
                            strokeLinecap="round"
                            className={cn(swell, "[stroke-dasharray:1] [stroke-dashoffset:var(--shaft)]")}
                        />
                        <path d="M3 1.5 5.5 4 3 6.5" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </span>
            </span>
        </Link>
    );
}
