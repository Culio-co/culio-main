"use client"

import Link from "next/link"
import type * as React from "react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

/** Label + control + hint/error, with the hint wired to aria-describedby by id. */
export function FormField({ id, label, hint, error, children, className }: {
    id: string; label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; className?: string
}) {
    return (
        <div className={cn("grid gap-1.5", className)}>
            <Label htmlFor={id}>{label}</Label>
            {children}
            {hint && !error && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
            {error && <p id={`${id}-error`} role="alert" className="text-xs text-destructive">{error}</p>}
        </div>
    )
}

export const selectClass = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"

/** Small section card used across A's dashboard screens. */
export function Panel({ title, description, actions, children, className }: {
    title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string
}) {
    return (
        <section className={cn("grid gap-4 rounded-xl border bg-card p-5", className)}>
            {(title || actions) && (
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        {title && <h2 className="font-semibold">{title}</h2>}
                        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
                    </div>
                    {actions}
                </div>
            )}
            {children}
        </section>
    )
}

/** A Button that navigates (renders a Next link, not a <button>). */
export function LinkButton({ href, children, ...props }: Omit<React.ComponentProps<typeof Button>, "render" | "nativeButton"> & { href: string }) {
    return <Button {...props} nativeButton={false} render={<Link href={href} />}>{children}</Button>
}
