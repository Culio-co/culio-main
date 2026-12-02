"use client"

import { IconArrowLeft } from "@tabler/icons-react"
import { motion, useReducedMotion, type Transition } from "motion/react"
import Link from "next/link"
import { useEffect, useRef } from "react"

import HalftoneBackground from "@/components/auth/halftone-background"
import { FRAME } from "@/components/marketing/section-kit"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const TAU = Math.PI * 2
const STEP = 0.035
const ALPHA_BINS = 32

/** Shared enter timeline (ms) so the canvas and the DOM stay in step. */
const LINE_START = 250
const LINE_DURATION = 850
const FAN_START = 950
const FAN_DURATION = 1500

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const
const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const

const DESCRIPTION = "This page doesn't exist or has moved. Let's get you back to a conversation."

type Arc = { start: number; length: number; lines: number; weight: number }
type Ring = { lat: number; phase: number; speed: number; gaps: Arc[]; bands: Arc[]; ticks: number[] }

const mulberry32 = (seed: number) => () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const buildRings = (count: number, seed: number): Ring[] => {
    const rand = mulberry32(seed)
    return Array.from({ length: count }, (_, i) => {
        const lat = -0.9 + (1.8 * i) / Math.max(count - 1, 1)
        const gaps = Array.from({ length: 2 + Math.floor(rand() * 2) }, () => ({
            start: rand() * TAU,
            length: 0.04 + rand() * 0.05,
            lines: 0,
            weight: 0,
        }))
        const bands = Array.from({ length: 2 + Math.floor(rand() * 3) }, () => ({
            start: rand() * TAU,
            length: 0.35 + rand() * 1.1,
            lines: 1 + Math.floor(rand() * 3),
            weight: 0.9 + rand() * 0.8,
        }))
        const ticks = Array.from({ length: 1 + Math.floor(rand() * 3) }, () => rand() * TAU)
        return {
            lat,
            phase: rand() * TAU,
            speed: (0.22 + rand() * 0.22) * (rand() > 0.15 ? 1 : -1),
            gaps,
            bands,
            ticks,
        }
    })
}

const inArc = (angle: number, arc: Arc) => (((angle - arc.start) % TAU) + TAU) % TAU < arc.length
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3)
const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
const easeOutBack = (x: number) => 1 + 2.25 * Math.pow(x - 1, 3) + 1.25 * Math.pow(x - 1, 2)
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const seconds = (ms: number) => ms / 1000

/**
 * A sphere of segmented rings drawn on a canvas. It starts as a line between the two fours,
 * unfolds, then keeps spinning. Strokes take the canvas's `color`, so a text-* class sets them.
 */
function CoilSphere({ ringCount = 14, speed = 1, seed = 7, className }: { ringCount?: number; speed?: number; seed?: number; className?: string }) {
    const canvasRef = useRef<HTMLCanvasElement>(null)

    useEffect(() => {
        const canvas = canvasRef.current
        const ctx = canvas?.getContext("2d")
        if (!canvas || !ctx) return

        const rings = buildRings(ringCount, seed)
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        let width = 0
        let height = 0
        let frame = 0
        let visible = true
        let start: number | null = null
        let color = getComputedStyle(canvas).color
        let colorCheckedAt = 0

        const resize = () => {
            const rect = canvas.getBoundingClientRect()
            const dpr = Math.min(window.devicePixelRatio || 1, 2)
            width = rect.width
            height = rect.height
            canvas.width = Math.round(width * dpr)
            canvas.height = Math.round(height * dpr)
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        }

        const draw = (now: number) => {
            if (start === null) start = now
            const elapsed = now - start
            const lineT = reduced ? 1 : clamp01((elapsed - LINE_START) / LINE_DURATION)
            const fanT = reduced ? 1 : clamp01((elapsed - FAN_START) / FAN_DURATION)
            const lineE = easeInOutCubic(lineT)
            const fanE = easeOutCubic(fanT)
            const fanBack = easeOutBack(fanT)
            const detail = clamp01((fanT - 0.12) / 0.6)
            const time = reduced ? 0 : (elapsed / 1000) * speed

            ctx.clearRect(0, 0, width, height)
            // Re-read the colour now and then so a theme switch carries over without per-frame style work.
            if (now - colorCheckedAt > 500) {
                color = getComputedStyle(canvas).color
                colorCheckedAt = now
            }
            ctx.strokeStyle = color
            ctx.lineCap = "butt"
            if (lineE <= 0) return

            const R = Math.min(width, height) * 0.46
            const cx = width / 2
            const cy = height / 2
            // Edge-on while collapsed, lifts past its rest tilt mid-unfold, then settles.
            const elevation = 0.17 * fanE + 0.34 * Math.sin(Math.PI * fanE)
            const roll = -0.14 * fanE
            const spin = Math.pow(1 - fanE, 3) * 6
            const halfRange = (Math.PI / 2) * (lineE + clamp01(fanT * 2.5))
            const sinE = Math.sin(elevation)
            const cosE = Math.cos(elevation)
            const sinR = Math.sin(roll)
            const cosR = Math.cos(roll)
            const bandGap = Math.max(1.6, R * 0.013) * detail

            const strokes = new Map<string, { alpha: number; width: number; path: Path2D }>()

            const project = (a: number, lat: number, dy: number) => {
                const r = Math.sqrt(Math.max(0, 1 - lat * lat))
                const x = Math.cos(a) * r
                const z = Math.sin(a) * r
                const y1 = -lat * cosE + z * sinE
                return { x: cx + (x * cosR - y1 * sinR) * R, y: cy + (x * sinR + y1 * cosR) * R + dy }
            }

            const pathFor = (alpha: number, weight: number) => {
                const bin = Math.min(ALPHA_BINS - 1, Math.max(0, Math.round(alpha * (ALPHA_BINS - 1))))
                const lineWidth = Math.round(weight * 10) / 10
                const key = `${bin}:${lineWidth}`
                let stroke = strokes.get(key)
                if (!stroke) {
                    stroke = { alpha: bin / (ALPHA_BINS - 1), width: lineWidth, path: new Path2D() }
                    strokes.set(key, stroke)
                }
                return stroke.path
            }

            const from = Math.PI / 2 - halfRange
            const to = Math.PI / 2 + halfRange

            for (const ring of rings) {
                const lat = Math.max(-0.97, Math.min(0.97, ring.lat * fanBack))
                const rotation = ring.phase + time * ring.speed + spin * (ring.speed > 0 ? 1 : -1)
                const polar = 0.35 + 0.65 * (1 - Math.abs(ring.lat) ** 2)
                const shade = polar + (1 - polar) * (1 - fanE)

                // A screen-fixed grid for curvature plus exact band and gap edges, so dashes slide instead of snapping.
                const breaks: number[] = []
                for (let a = from; a < to; a += STEP) breaks.push(a)
                breaks.push(to)
                const addEdge = (localAngle: number) => {
                    const a = from + ((((localAngle + rotation - from) % TAU) + TAU) % TAU)
                    if (a > from && a < to) breaks.push(a)
                }
                for (const arc of [...(detail > 0.5 ? ring.gaps : []), ...(detail > 0 ? ring.bands : [])]) {
                    addEdge(arc.start)
                    addEdge(arc.start + arc.length)
                }
                breaks.sort((x, y) => x - y)

                for (let i = 0; i < breaks.length - 1; i++) {
                    const a0 = breaks[i]
                    const a1 = breaks[i + 1]
                    if (a1 - a0 < 1e-5) continue
                    const mid = (a0 + a1) / 2
                    const local = mid - rotation
                    if (detail > 0.5 && ring.gaps.some((gap) => inArc(local, gap))) continue

                    const front = (Math.sin(mid) + 1) / 2
                    const baseAlpha = (0.12 + 0.6 * front) * shade
                    const band = detail > 0 ? ring.bands.find((b) => inArc(local, b)) : undefined
                    const lines = band ? band.lines : 1

                    for (let line = 0; line < lines; line++) {
                        const dy = (line - (lines - 1) / 2) * bandGap
                        const p0 = project(a0, lat, dy)
                        const p1 = project(a1, lat, dy)
                        const alpha = band ? Math.min(1, baseAlpha * (0.8 + 0.55 * detail)) : baseAlpha * 0.8
                        // Stacked rings read as one bold stroke until they unfold.
                        const collapsed = 1 - fanE
                        const weight = band ? 0.75 + (band.weight - 0.75) * detail : 0.75
                        const path = pathFor(Math.min(1, alpha + collapsed * 0.55), weight + collapsed * 0.6)
                        path.moveTo(p0.x, p0.y)
                        path.lineTo(p1.x, p1.y)
                    }
                }

                if (detail <= 0) continue
                for (const tick of ring.ticks) {
                    const a = ((((tick + rotation - from) % TAU) + TAU) % TAU) + from
                    if (a > to) continue
                    const front = (Math.sin(a) + 1) / 2
                    const base = project(a, lat, 0)
                    const path = pathFor((0.1 + 0.55 * front) * polar * detail, 1)
                    path.moveTo(base.x, base.y)
                    path.lineTo(base.x, base.y + Math.max(3, R * 0.03))
                }
            }

            strokes.forEach(({ alpha, width: lineWidth, path }) => {
                ctx.globalAlpha = alpha
                ctx.lineWidth = lineWidth
                ctx.stroke(path)
            })
            ctx.globalAlpha = 1
        }

        const loop = (now: number) => {
            if (visible) draw(now)
            if (!reduced) frame = requestAnimationFrame(loop)
        }

        resize()
        const resizeObserver = new ResizeObserver(() => {
            resize()
            if (reduced) draw(performance.now())
        })
        resizeObserver.observe(canvas)
        const intersectionObserver = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting
        })
        intersectionObserver.observe(canvas)
        frame = requestAnimationFrame(loop)

        return () => {
            cancelAnimationFrame(frame)
            resizeObserver.disconnect()
            intersectionObserver.disconnect()
        }
    }, [ringCount, speed, seed])

    return <canvas ref={canvasRef} aria-hidden="true" className={cn("size-40 shrink-0 text-primary sm:size-64 md:size-80 lg:size-96", className)} />
}

function Digit({ side, reduced }: { side: -1 | 1; reduced: boolean }) {
    return (
        <motion.span
            aria-hidden="true"
            className="block"
            initial={reduced ? false : { x: `${side * -0.7}em` }}
            animate={{ x: "0em" }}
            transition={{ duration: seconds(LINE_DURATION), delay: seconds(LINE_START), ease: EASE_IN_OUT }}
        >
            <span className="block overflow-hidden py-2">
                <motion.span
                    className="block"
                    initial={reduced ? false : { y: "110%", rotate: side * 8, filter: "blur(8px)" }}
                    animate={{ y: "0%", rotate: 0, filter: "blur(0px)" }}
                    transition={{ duration: 1.1, delay: 0.05, ease: EASE_OUT_EXPO }}
                >
                    4
                </motion.span>
            </span>
        </motion.span>
    )
}

/**
 * The site-wide 404: a line draws between the fours, pushes them apart and unfolds into a
 * spinning sphere of rings, then the copy and actions rise in. Sits in the marketing frame,
 * between the nav and the footer.
 */
export function Coil404() {
    const reduced = useReducedMotion() ?? false
    const copyDelay = seconds(FAN_START + FAN_DURATION * 0.35)
    const words = DESCRIPTION.split(" ")
    const actionsDelay = copyDelay + words.length * 0.035 + 0.15
    const reveal: Transition = { duration: 0.9, ease: EASE_OUT_EXPO }

    return (
        <section aria-labelledby="not-found-title" className="relative isolate flex flex-1 flex-col overflow-clip">
            <div aria-hidden="true" className={cn(FRAME, "pointer-events-none absolute inset-x-0 top-0 -z-10 h-56 overflow-hidden border-x-0 sm:h-64")}>
                <HalftoneBackground subtle />
            </div>

            <div className={cn(FRAME, "flex flex-1 flex-col items-center px-5 sm:px-8")}>
                <div className="flex flex-1 flex-col items-center justify-center py-12">
                    <h1 id="not-found-title" className="flex items-center gap-2 text-7xl font-medium tracking-tighter text-foreground sm:gap-6 sm:text-9xl md:gap-10 md:text-[11rem] lg:text-[13rem]">
                        <span className="sr-only">404: Page not found</span>
                        <Digit side={-1} reduced={reduced} />
                        <CoilSphere />
                        <Digit side={1} reduced={reduced} />
                    </h1>

                    <p className="mt-8 max-w-md text-center text-base text-balance text-muted-foreground md:mt-12 md:text-lg">
                        {words.map((word, index) => (
                            <motion.span
                                key={`${word}-${index}`}
                                className="inline-block whitespace-pre"
                                initial={reduced ? false : { opacity: 0, y: 6, filter: "blur(6px)" }}
                                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                                transition={{ ...reveal, delay: copyDelay + index * 0.035 }}
                            >
                                {index < words.length - 1 ? `${word} ` : word}
                            </motion.span>
                        ))}
                    </p>

                    <motion.div
                        className="mt-8 flex flex-wrap items-center justify-center gap-3"
                        initial={reduced ? false : { opacity: 0, y: 12, filter: "blur(6px)" }}
                        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                        transition={{ ...reveal, delay: actionsDelay }}
                    >
                        <Link href="/" className={buttonVariants({ size: "lg", className: "px-5" })}>
                            <IconArrowLeft aria-hidden="true" />
                            Back to home
                        </Link>
                        <Link href="/contact" className={buttonVariants({ variant: "secondary", size: "lg", className: "px-5" })}>
                            Contact us
                        </Link>
                    </motion.div>
                </div>
            </div>
        </section>
    )
}
