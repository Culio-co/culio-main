import Image from "next/image"
import Link from "next/link"
import type { ReactNode } from "react"

import { marketingHref } from "@/lib/site-urls"
import { cn } from "@/lib/utils"
import HalftoneBackground from "./halftone-background"

export function AuthScreen({
    children,
    className,
    halftone = true,
}: {
    children: ReactNode
    className?: string
    halftone?: boolean
}) {
    return (
        <main
            className={cn(
                "relative isolate flex min-h-dvh items-center justify-center overflow-hidden",
                "bg-background px-6 py-12 text-foreground",
                className,
            )}
        >
            {halftone && <HalftoneBackground />}
            {children}
        </main>
    )
}

export function AuthPanel({
    children,
    footer,
    className,
    labelledBy = "auth-title",
}: {
    children: ReactNode
    footer?: ReactNode
    className?: string
    labelledBy?: string
}) {
    return (
        <section
            aria-labelledby={labelledBy}
            className={cn("w-full max-w-88 rounded-3xl border bg-muted dark:border-white/10 p-1", className)}
        >
            <div className="rounded-[calc(var(--radius-3xl)-4px)] border bg-card px-7 py-8">
                {children}
            </div>
            {footer && (
                <p className="px-3 py-3 text-center text-xs md:text-sm text-muted-foreground">{footer}</p>
            )}
        </section>
    )
}

export function AuthLogo() {
    return (
        <Link
            href={marketingHref("/")}
            aria-label="Culio home"
            className="mx-auto mb-2 block w-fit"
        >
            <Image
                src="/assets/culio-logo-icon.svg"
                className="size-16"
                width={64}
                height={64}
                alt="Culio"
                priority
            />
        </Link>
    )
}
