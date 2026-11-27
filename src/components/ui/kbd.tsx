"use client"

import { Children, Fragment, useEffect, useState, type ComponentProps, type ReactNode } from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const kbdVariants = cva(
  "pointer-events-none inline-flex w-fit shrink-0 items-center justify-center gap-1 border-muted-foreground/30 bg-background font-sans font-medium text-foreground select-none transition-[translate,border-color,border-width,background-color] duration-100 ease-out data-pressed:border-muted-foreground/70 data-pressed:bg-muted motion-reduce:transition-none motion-reduce:data-pressed:translate-y-0 dark:bg-input/30 dark:data-pressed:bg-muted in-data-[slot=tooltip-content]:bg-background/20 in-data-[slot=tooltip-content]:text-background [&_svg:not([class*='size-'])]:size-3",
  {
    variants: {
      size: {
        sm: "h-6 min-w-6 rounded-md border border-b-2 px-1 text-xs data-pressed:translate-y-px data-pressed:border-b",
        default: "h-7 min-w-7 rounded-lg border border-b-3 px-1.5 text-sm data-pressed:translate-y-0.5 data-pressed:border-b",
        lg: "h-9 min-w-9 rounded-xl border-2 border-b-4 px-2 text-base data-pressed:translate-y-0.5 data-pressed:border-b-2",
      },
    },
    defaultVariants: { size: "default" },
  }
)

type KbdProps = ComponentProps<"kbd"> & VariantProps<typeof kbdVariants> & {
  listenKey?: string
  pressed?: boolean
}

function Kbd({ className, listenKey, pressed, size = "default", ...props }: KbdProps) {
  const [heldKey, setHeldKey] = useState("")
  useEffect(() => {
    if (!listenKey || pressed !== undefined) return
    const matches = (event: KeyboardEvent) => event.key.toLowerCase() === listenKey.toLowerCase()
    const release = () => setHeldKey("")
    const down = (event: KeyboardEvent) => { if (matches(event)) setHeldKey(listenKey) }
    const up = (event: KeyboardEvent) => { if (matches(event) || event.key === "Meta") release() }
    window.addEventListener("keydown", down)
    window.addEventListener("keyup", up)
    window.addEventListener("blur", release)
    return () => {
      window.removeEventListener("keydown", down)
      window.removeEventListener("keyup", up)
      window.removeEventListener("blur", release)
    }
  }, [listenKey, pressed])

  return (
    <kbd data-slot="kbd" data-size={size} data-pressed={(pressed ?? (listenKey === heldKey)) || undefined}
      className={cn(kbdVariants({ size }), className)} {...props} />
  )
}

type KbdGroupProps = ComponentProps<"span"> & { separator?: ReactNode }

function KbdGroup({ className, children, separator, ...props }: KbdGroupProps) {
  return (
    <span data-slot="kbd-group" className={cn("inline-flex items-center gap-1 text-sm text-muted-foreground", className)} {...props}>
      {Children.toArray(children).map((child, index) => (
        <Fragment key={index}>
          {index > 0 && separator != null && <span aria-hidden="true">{separator}</span>}
          {child}
        </Fragment>
      ))}
    </span>
  )
}

export { Kbd, KbdGroup, kbdVariants }
export type { KbdProps, KbdGroupProps }
