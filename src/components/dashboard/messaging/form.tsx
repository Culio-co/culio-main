"use client"

import Link from "next/link"
import type * as React from "react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { Panel } from "@/components/dashboard/kit/presentation"
import { selectClassName } from "@/components/dashboard/kit/controls"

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

export const selectClass = cn(selectClassName, "h-9 w-full")

/** Section card used across the dashboard's screens. */
export { Panel }

/** A Button that navigates (renders a Next link, not a <button>). */
export function LinkButton({ href, children, ...props }: Omit<React.ComponentProps<typeof Button>, "render" | "nativeButton"> & { href: string }) {
    return <Button size="md" {...props} nativeButton={false} render={<Link href={href} />}>{children}</Button>
}
