"use client"

import { motion, useInView, useReducedMotion } from "motion/react"
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react"

import { productScenes } from "@/components/product-scenes"
import { cn } from "@/lib/utils"

/*
 * How it works on product pages: a row of step tabs over a wide stage that plays that
 * step's hairline scene. Steps play through on their own while the section is in view:
 * the active tab's underline fills, then the next step starts. Picking a tab jumps there
 * and carries on from it.
 */

const STEP_MS = 7000

export function ProductSteps({ slug, steps }: { slug: string; steps: { title: string; body: string }[] }) {
    const scenes = productScenes[slug]
    const id = useId()
    const reduced = useReducedMotion() ?? false
    const ref = useRef<HTMLDivElement>(null)
    const inView = useInView(ref, { amount: 0.35 })
    const [active, setActive] = useState(0)
    const tabs = useRef<(HTMLButtonElement | null)[]>([])
    const running = inView && !reduced

    useEffect(() => {
        if (!running) return
        const timer = window.setTimeout(() => setActive(index => (index + 1) % steps.length), STEP_MS)
        return () => window.clearTimeout(timer)
    }, [running, active, steps.length])

    if (!scenes) return null
    const Scene = scenes[active]

    function pick(index: number) {
        setActive(index)
    }

    function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
        const last = steps.length - 1
        const next = { ArrowRight: active === last ? 0 : active + 1, ArrowLeft: active === 0 ? last : active - 1, Home: 0, End: last }[event.key]
        if (next === undefined) return
        event.preventDefault()
        pick(next)
        tabs.current[next]?.focus()
    }

    return (
        <div ref={ref}>
            <div role="tablist" aria-label="Steps" className="grid grid-cols-3 border-t border-dashed border-border">
                {steps.map((step, index) => {
                    const selected = index === active
                    return (
                        <button
                            key={step.title}
                            ref={node => {
                                tabs.current[index] = node
                            }}
                            type="button"
                            role="tab"
                            id={`${id}-tab-${index}`}
                            aria-selected={selected}
                            aria-controls={`${id}-panel`}
                            tabIndex={selected ? 0 : -1}
                            onClick={() => pick(index)}
                            onKeyDown={onKeyDown}
                            className={cn(
                                "relative flex min-h-16 items-center justify-center gap-2 border-r border-dashed border-border px-3 py-4 text-center text-sm font-medium outline-none transition-colors duration-200 last:border-r-0 focus-visible:bg-muted/50 md:text-base",
                                selected ? "text-foreground" : "text-muted-foreground hover:bg-muted/40 hover:text-foreground",
                            )}
                        >
                            <span className={cn("font-mono text-xs tabular-nums sm:hidden", selected ? "text-primary" : "text-muted-foreground")}>{String(index + 1).padStart(2, "0")}</span>
                            <span className="max-sm:hidden">{step.title}</span>
                            {/* The underline fills across the step's time, then the next step takes over. It sits 1px low and above
                                the panel, covering the dashed rule under the tab so the rule doesn't show through. */}
                            {selected && (
                                <span aria-hidden="true" className="absolute inset-x-0 -bottom-px z-10 h-0.5 overflow-hidden bg-[color-mix(in_oklab,var(--primary)_20%,var(--background))]">
                                    <motion.span
                                        key={`${active}-${running}`}
                                        className="block h-full origin-left bg-primary"
                                        initial={{ scaleX: running ? 0 : 1 }}
                                        animate={{ scaleX: 1 }}
                                        transition={{ duration: running ? STEP_MS / 1000 : 0, ease: "linear" }}
                                    />
                                </span>
                            )}
                        </button>
                    )
                })}
            </div>

            <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${active}`} className="border-t border-dashed border-border">
                {/* The stage is 20% shorter than 4:3 / 16:9 and the drawing gets 80% of its width, so scenes
                    draw at four-fifths size whichever side limits them. */}
                <div className="relative flex aspect-5/3 w-full justify-center sm:aspect-20/9">
                    <div className="h-full w-4/5">
                        {/* Remounted per step, so each scene plays its story from the start. */}
                        <Scene key={active} play={!reduced} />
                    </div>
                </div>
                <div className="border-t border-dashed border-border px-6 py-6 text-center md:px-8">
                    <p className="text-base font-medium sm:hidden">{steps[active].title}</p>
                    <p className="text-base text-muted-foreground max-sm:mt-1">{steps[active].body}</p>
                </div>
            </div>
        </div>
    )
}
