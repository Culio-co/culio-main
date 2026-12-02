"use client"

import { IconTableFilled } from "@tabler/icons-react"
import { motion, useReducedMotion, useSpring, type Variants } from "motion/react"
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"

import { Eyebrow } from "@/components/marketing/section-kit"
import { cn } from "@/lib/utils"

import type { ComparisonGroup, ComparisonValue } from "./plan-comparison-data"

/*
 * Full plan comparison under the pricing cards. Adapted from the Strata comparison block to the
 * marketing frame: dashed rules, the `// label \\` group strips, and the plan buttons from the cards.
 */

export type ComparisonPlan = {
    id: string
    name: string
    price: ReactNode
    suffix?: string
    /** Tinted column, matching the plan the cards push. */
    featured?: boolean
    action: ReactNode
}

const FRAME = "mx-auto w-full max-w-[calc(100%-2rem)] border-x border-dashed border-border md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312"
const EASE = [0.22, 1, 0.36, 1] as const
const GLIDE = { stiffness: 620, damping: 46, mass: 0.6 }
const FADE = { stiffness: 320, damping: 34 }

// Row stagger for the mobile plan swap, as static classes so Tailwind can see them.
const SWAP_DELAYS = ["", "[--swap-delay:24ms]", "[--swap-delay:48ms]", "[--swap-delay:72ms]", "[--swap-delay:96ms]", "[--swap-delay:120ms]"]

type MotionSet = Record<"group" | "row" | "value" | "ring" | "tick" | "dash", Variants>

const delay = (col: number) => 0.08 + col * 0.07

const FULL_MOTION: MotionSet = {
    group: { hidden: {}, visible: { transition: { staggerChildren: 0.045 } } },
    row: {
        hidden: { opacity: 0, y: 12 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } },
    },
    value: {
        hidden: { opacity: 0, y: 6, filter: "blur(4px)" },
        visible: (col: number) => ({ opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.45, ease: EASE, delay: delay(col) } }),
    },
    // Filled disc pops in, then the tick draws across it.
    ring: {
        hidden: { scale: 0, opacity: 0 },
        visible: (col: number) => ({ scale: 1, opacity: 1, transition: { duration: 0.45, ease: EASE, delay: delay(col) } }),
    },
    tick: {
        hidden: { pathLength: 0, opacity: 0 },
        visible: (col: number) => ({
            pathLength: 1,
            opacity: 1,
            transition: { pathLength: { duration: 0.3, ease: EASE, delay: delay(col) + 0.28 }, opacity: { duration: 0.01, delay: delay(col) + 0.28 } },
        }),
    },
    dash: {
        hidden: { opacity: 0, scaleX: 0 },
        visible: (col: number) => ({ opacity: 1, scaleX: 1, transition: { duration: 0.4, ease: EASE, delay: delay(col) } }),
    },
}

const STILL: Variants = { hidden: {}, visible: {} }
const REDUCED_MOTION: MotionSet = {
    group: STILL,
    row: { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { duration: 0.2 } } },
    value: STILL,
    ring: STILL,
    tick: STILL,
    dash: STILL,
}

function CellValue({ value, col, motionSet, featured }: { value: ComparisonValue; col: number; motionSet: MotionSet; featured?: boolean }) {
    if (value === true) {
        return (
            <>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={cn("size-5", featured && "text-primary")}>
                    <motion.circle cx="12" cy="12" r="10" fill="currentColor" className="origin-center [transform-box:fill-box]" variants={motionSet.ring} custom={col} />
                    <motion.path
                        d="m8 12.25 2.75 2.75 5.25-6"
                        stroke="white"
                        strokeWidth="2.25"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={featured ? undefined : "dark:stroke-black"}
                        variants={motionSet.tick}
                        custom={col}
                    />
                </svg>
                <span className="sr-only">Included</span>
            </>
        )
    }

    if (value === false) {
        return (
            <>
                <motion.span aria-hidden="true" className="h-px w-2.5 bg-muted-foreground/60" variants={motionSet.dash} custom={col} />
                <span className="sr-only">Not included</span>
            </>
        )
    }

    return (
        <motion.span className="inline-block tabular-nums" variants={motionSet.value} custom={col}>
            {value}
        </motion.span>
    )
}

export function PlanComparison({ plans, groups, defaultPlan }: { plans: ComparisonPlan[]; groups: ComparisonGroup[]; defaultPlan?: string }) {
    const id = useId()
    const reduced = useReducedMotion()
    const motionSet = reduced ? REDUCED_MOTION : FULL_MOTION

    const [active, setActive] = useState(() => {
        const index = plans.findIndex(plan => plan.id === defaultPlan || (!defaultPlan && plan.featured))
        return Math.max(index, 0)
    })
    // The swap animation only switches on after the first tab change, so it never competes with the entrance.
    const [swap, setSwap] = useState<"none" | "left" | "right">("none")

    const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
    const bodyRef = useRef<HTMLDivElement>(null)
    const hovering = useRef({ row: false, col: false })
    // The hovered column brightens its values, like the hovered row (which uses CSS group hover).
    const [hoverCol, setHoverCol] = useState<number | null>(null)

    const rowY = useSpring(0, GLIDE)
    const rowHeight = useSpring(0, GLIDE)
    const rowOpacity = useSpring(0, FADE)
    const colX = useSpring(0, GLIDE)
    const colWidth = useSpring(0, GLIDE)
    const colOpacity = useSpring(0, FADE)

    const selectPlan = (index: number) => {
        if (index === active || !plans[index]) return
        setSwap(index > active ? "right" : "left")
        setActive(index)
    }

    const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
        const last = plans.length - 1
        const next = { ArrowRight: active === last ? 0 : active + 1, ArrowLeft: active === 0 ? last : active - 1, Home: 0, End: last }[event.key]
        if (next === undefined) return
        event.preventDefault()
        selectPlan(next)
        tabRefs.current[next]?.focus()
    }

    const hideHighlight = () => {
        hovering.current = { row: false, col: false }
        setHoverCol(null)
        rowOpacity.set(0)
        colOpacity.set(0)
    }

    // Glide between rows and columns once the pointer is already inside; jump on first entry.
    const onPointerOver = (event: PointerEvent<HTMLDivElement>) => {
        const body = bodyRef.current
        if (!body || event.pointerType !== "mouse") return
        const target = event.target as HTMLElement
        const bounds = body.getBoundingClientRect()

        const row = target.closest<HTMLElement>("[data-comparison-row]")
        if (!row) return hideHighlight()
        const rowRect = row.getBoundingClientRect()
        const glideRow = hovering.current.row && !reduced
        rowY[glideRow ? "set" : "jump"](rowRect.top - bounds.top)
        rowHeight[glideRow ? "set" : "jump"](rowRect.height)
        hovering.current.row = true
        rowOpacity.set(1)

        const cell = target.closest<HTMLElement>("[data-comparison-col]")
        if (!cell) {
            hovering.current.col = false
            setHoverCol(null)
            colOpacity.set(0)
            return
        }
        const cellRect = cell.getBoundingClientRect()
        const glideCol = hovering.current.col && !reduced
        colX[glideCol ? "set" : "jump"](cellRect.left - bounds.left)
        colWidth[glideCol ? "set" : "jump"](cellRect.width)
        hovering.current.col = true
        setHoverCol(Number(cell.dataset.comparisonCol))
        colOpacity.set(1)
    }

    const swapClass = cn(
        swap !== "none" && "max-md:animate-plan-swap motion-reduce:animate-none",
        swap === "left" && "[--swap-from:-0.75rem]",
    )

    const columnClass = (plan: ComparisonPlan, index: number) =>
        cn("min-w-0 flex-1 basis-0 border-l border-dashed border-border", plan.featured && "bg-muted/50", index !== active && "max-md:hidden")

    const table = (
        <div role="table" aria-label="Plan comparison" className="relative">
            {/* Pinned under the site navigation while the rows scroll past. */}
            <div className="sticky top-16.5 z-30 bg-background md:top-15.5">
                {plans.length > 1 && (
                    <div className="border-b border-dashed border-border p-3 md:hidden">
                        <div role="tablist" aria-label="Plan shown" className="flex rounded-[10px] bg-muted/50 p-1 ring ring-border/50 dark:bg-background">
                            {plans.map((plan, index) => {
                                const selected = index === active
                                return (
                                    <button
                                        key={plan.id}
                                        ref={node => {
                                            tabRefs.current[index] = node
                                        }}
                                        type="button"
                                        role="tab"
                                        aria-selected={selected}
                                        tabIndex={selected ? 0 : -1}
                                        onClick={() => selectPlan(index)}
                                        onKeyDown={onTabKeyDown}
                                        className={cn(
                                            "relative h-8 min-w-0 flex-1 rounded-lg px-2 text-sm font-medium outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-ring",
                                            selected ? "opacity-100" : "opacity-65 hover:opacity-85",
                                        )}
                                    >
                                        {selected && (
                                            <motion.span
                                                aria-hidden="true"
                                                layoutId={`${id}-tab`}
                                                className="absolute inset-0 rounded-lg bg-background shadow-sm dark:bg-muted"
                                                transition={{ type: "tween", duration: reduced ? 0 : 0.2, ease: "easeInOut" }}
                                            />
                                        )}
                                        <span className="relative block truncate">{plan.name}</span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>
                )}

                <div role="row" className="flex border-b border-dashed border-border">
                    <div role="columnheader" className="flex shrink-0 basis-1/2 items-end px-5 py-5 md:basis-1/3 md:px-8">
                        <span className="text-sm text-muted-foreground">Features</span>
                    </div>
                    {plans.map((plan, index) => (
                        <div key={plan.id} role="columnheader" className={cn("flex flex-col justify-end px-3 py-5 md:px-4", columnClass(plan, index))}>
                            <div className={cn("flex flex-col gap-3", swapClass)}>
                                <div>
                                    <span className="block text-base font-medium">{plan.name}</span>
                                    <span className="mt-1 flex items-baseline gap-1">
                                        <span className="text-2xl font-medium tracking-tighter tabular-nums md:text-3xl">{plan.price}</span>
                                        {plan.suffix && <span className="text-xs text-muted-foreground">{plan.suffix}</span>}
                                    </span>
                                </div>
                                {plan.action}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            <div ref={bodyRef} className="relative" onPointerOver={onPointerOver} onPointerLeave={hideHighlight}>
                <motion.div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-primary/15" style={{ y: rowY, height: rowHeight, opacity: rowOpacity }} />
                <motion.div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-10 bg-primary/15 max-md:hidden" style={{ x: colX, width: colWidth, opacity: colOpacity }} />

                {groups.map((group, groupIndex) => (
                    <motion.div key={group.title} role="rowgroup" variants={motionSet.group} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.1 }}>
                        <motion.div
                            role="row"
                            variants={motionSet.row}
                            className={cn("relative z-20 flex items-center gap-2.5 bg-muted/40 px-5 py-3 text-base font-medium md:px-8", groupIndex > 0 && "border-t border-dashed border-border")}
                        >
                            <span role="columnheader" aria-colspan={plans.length + 1}>
                                {group.title}
                            </span>
                        </motion.div>

                        {group.rows.map((row, rowIndex) => (
                            <motion.div key={row.label} role="row" data-comparison-row variants={motionSet.row} className="group/row flex border-t border-dashed border-border">
                                <div role="rowheader" className="flex shrink-0 basis-1/2 items-center px-5 py-4 text-sm text-foreground md:basis-1/3 md:px-8">
                                    {row.label}
                                </div>
                                {plans.map((plan, index) => (
                                    <div
                                        key={plan.id}
                                        role="cell"
                                        data-comparison-col={index}
                                        className={cn(
                                            "flex items-center px-3 py-4 text-sm text-muted-foreground transition-colors duration-200 group-hover/row:text-foreground md:px-4",
                                            hoverCol === index && "text-foreground",
                                            columnClass(plan, index),
                                        )}
                                    >
                                        <span className={cn("inline-flex items-center", swapClass, SWAP_DELAYS[Math.min(rowIndex, SWAP_DELAYS.length - 1)])}>
                                            <CellValue value={row.values[index] ?? false} col={index} motionSet={motionSet} featured={plan.featured} />
                                        </span>
                                    </div>
                                ))}
                            </motion.div>
                        ))}
                    </motion.div>
                ))}
            </div>
        </div>
    )

    return (
        <section id="compare" aria-labelledby={`${id}-title`} className="scroll-mt-18">
            {/* Same arrangement as the FAQ header: label on the left, title and line on the right. */}
            <div className={FRAME}>
                <header className="grid min-h-64 content-start gap-7 px-5 pt-10 pb-14 sm:px-8 md:min-h-74 md:grid-cols-[44%_minmax(0,1fr)] md:gap-0 md:px-0 md:pt-17">
                    <Eyebrow icon={IconTableFilled} open className="self-start md:mt-2 md:ml-8 lg:ml-12">
                        Compare plans
                    </Eyebrow>
                    <div className="min-w-0 md:px-8 lg:px-12">
                        <h2 id={`${id}-title`} className="text-4xl font-medium tracking-tight text-balance md:text-5xl">
                            Every feature,
                            <br />
                            <span className="text-primary">side by side</span>
                        </h2>
                        <p className="mt-4 max-w-72 text-base text-muted-foreground">See what each plan includes.</p>
                    </div>
                </header>
            </div>

            <div className="border-t border-dashed border-border">
                <div className={FRAME}>{table}</div>
            </div>
        </section>
    )
}
