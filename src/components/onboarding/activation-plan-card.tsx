import { useId, useRef, type ReactNode, type RefObject } from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { IconCheck, IconInfoCircle } from "@tabler/icons-react"

import {
    displayCurrencies,
    formatPrice,
    type DisplayCurrency,
} from "@/lib/activation-currency"
import { cn } from "@/lib/utils"

import type { ActivationPlan } from "./activation-plans"

const digits = Array.from({ length: 10 }, (_, n) => n)
const enterEase = [0.22, 1, 0.36, 1] as const

export function MoneyTicker({ amount, currency }: {
    amount: number
    currency: DisplayCurrency
}) {
    const reduced = useReducedMotion()
    const formatted = formatPrice(amount, currency)
    const { symbol } = displayCurrencies[currency]
    const characters = amount.toLocaleString("en-US").split("")

    return (
        <span>
            <span className="sr-only">{formatted}</span>
            <span aria-hidden="true" className="inline-flex items-center tabular-nums">
                {currency === "GHS" ? (
                    <span>
                        {symbol.slice(0, -1)}
                        <span className="text-[0.85em] font-semibold">{symbol.slice(-1)}</span>
                    </span>
                ) : symbol}
                {characters.map((character, index) => {
                    const position = characters.length - index

                    if (!/\d/.test(character)) {
                        return <span key={position}>{character}</span>
                    }

                    return (
                        <span
                            key={position}
                            className="inline-block h-[1.2em] w-[.6em] overflow-hidden align-middle"
                        >
                            <motion.span
                                initial={false}
                                animate={{ y: `${-Number(character) * 10}%` }}
                                transition={{
                                    duration: reduced ? 0 : 0.9,
                                    delay: reduced ? 0 : index * 0.04,
                                    ease: enterEase,
                                }}
                                className="flex flex-col items-center"
                            >
                                {digits.map(digit => (
                                    <span
                                        key={digit}
                                        className="flex h-[1.2em] items-center justify-center leading-none"
                                    >
                                        {digit}
                                    </span>
                                ))}
                            </motion.span>
                        </span>
                    )
                })}
            </span>
        </span>
    )
}

const brickRows = [
    [70, 110, 120],
    [130, 90, 80],
    [55, 115, 75, 55],
    [100, 60, 140],
]

const bricks = brickRows.flatMap((row, index) => {
    let left = 0
    return row.map(width => {
        const brick = {
            x: left + 3,
            y: index * 58 + 3,
            width: width - 6,
            height: 52,
        }
        left += width
        return brick
    })
})

function BrickPattern({ inverted, cursor }: {
    inverted: boolean
    cursor: RefObject<SVGCircleElement | null>
}) {
    const id = useId()

    return (
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 size-full">
            <defs>
                <pattern
                    id={`${id}-bricks`}
                    width="300"
                    height="232"
                    patternUnits="userSpaceOnUse"
                    patternTransform="scale(.6)"
                >
                    {bricks.map(brick => (
                        <rect
                            key={`${brick.x}-${brick.y}`}
                            {...brick}
                            rx="14"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.6"
                        />
                    ))}
                </pattern>
                <radialGradient id={`${id}-glow`}>
                    <stop stopColor="currentColor" />
                    <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                </radialGradient>
                <mask id={`${id}-spot`} className="mask-type-alpha">
                    <circle ref={cursor} cx="0" cy="-500" r="200" fill={`url(#${id}-glow)`} />
                </mask>
            </defs>
            <rect
                width="100%"
                height="100%"
                fill={`url(#${id}-bricks)`}
                className={cn(
                    "mask-b-from-40% mask-b-to-90%",
                    inverted ? "opacity-5" : "opacity-[0.025]",
                )}
            />
            <rect
                width="100%"
                height="100%"
                fill={`url(#${id}-bricks)`}
                mask={`url(#${id}-spot)`}
                className={inverted ? "opacity-7" : "opacity-4"}
            />
        </svg>
    )
}

type ActivationPlanCardProps = {
    plan: ActivationPlan
    index: number
    price: ReactNode
    suffix?: string
    details?: string
    promo?: { label: ReactNode; note: ReactNode }
    action: ReactNode
    /** Shown beside the plan name, such as a current-plan marker. */
    badge?: ReactNode
    id?: string
    className?: string
    /** `container` splits into columns from the grid's own width (it needs `@container`), for pages beside a sidebar. */
    layout?: "viewport" | "container"
}

export function ActivationPlanCard({
    plan,
    index,
    price,
    suffix,
    details,
    promo,
    action,
    badge,
    id,
    className,
    layout = "viewport",
}: ActivationPlanCardProps) {
    const reduced = useReducedMotion()
    const cursor = useRef<SVGCircleElement>(null)
    const inverted = plan.id === "enterprise"
    // Light mode inverts the card to foreground; dark mode lifts it onto the card colour with white text instead.
    const muted = inverted ? "text-background/65 dark:text-white/65" : "text-muted-foreground"

    return (
        <motion.article
            id={id}
            initial={reduced ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{
                duration: reduced ? 0 : 0.7,
                delay: reduced ? 0 : index * 0.08,
                ease: enterEase,
            }}
            onPointerMove={event => {
                if (!cursor.current || reduced || event.pointerType !== "mouse") return
                const bounds = event.currentTarget.getBoundingClientRect()
                cursor.current.setAttribute("cx", String(event.clientX - bounds.left))
                cursor.current.setAttribute("cy", String(event.clientY - bounds.top))
            }}
            onPointerLeave={() => cursor.current?.setAttribute("cy", "-500")}
            className={cn(
                "relative isolate flex min-w-0 flex-col overflow-hidden border-b border-dashed border-border",
                "px-5 py-7 last:border-b-0",
                layout === "container"
                    ? "@3xl:row-span-5 @3xl:grid @3xl:grid-rows-subgrid @3xl:border-r @3xl:border-b-0 @3xl:last:border-r-0"
                    : "md:row-span-5 md:grid md:grid-rows-subgrid md:border-r md:border-b-0 md:last:border-r-0",
                inverted ? "bg-foreground text-background dark:bg-card dark:text-white" : "bg-background text-foreground",
                className,
            )}
        >
            {plan.id !== "trial" && <BrickPattern inverted={inverted} cursor={cursor} />}

            <div>
                <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-medium">{plan.name}</h2>
                    {badge}
                </div>
                <p className={cn("text-base md:text-sm", muted)}>{plan.description}</p>
            </div>
            <div className="mt-6 flex min-h-9 flex-wrap items-baseline gap-x-1.5">
                <span className="text-3xl font-medium tracking-tighter tabular-nums">{price}</span>
                {suffix && (
                    <span className={cn("relative text-base md:text-sm", muted)}>
                        <AnimatePresence mode="popLayout" initial={false}>
                            <motion.span
                                key={suffix}
                                className="inline-block"
                                initial={reduced ? false : { opacity: 0, y: 6, filter: "blur(4px)" }}
                                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6, filter: "blur(4px)" }}
                                transition={{ duration: reduced ? 0 : 0.35, ease: enterEase }}
                            >
                                {suffix}
                            </motion.span>
                        </AnimatePresence>
                    </span>
                )}
            </div>
            <div className="mt-5">{action}</div>
            <ul className="mt-6 flex flex-col gap-1">
                {plan.features.map(feature => (
                    <li
                        key={feature.label}
                        className={cn(
                            "flex min-h-6 items-center gap-2.5 text-base md:text-sm",
                            feature.inset && cn("pl-6", muted),
                        )}
                    >
                        <span
                            aria-hidden="true"
                            className={cn(
                                "flex shrink-0 [&_svg]:size-4",
                                inverted ? "text-white" : "text-muted-foreground",
                            )}
                        >
                            {feature.icon ?? <IconCheck strokeWidth={2} />}
                        </span>
                        <span>{feature.label}</span>
                        {feature.logos && (
                            <span className="flex shrink-0 items-center">
                                {feature.logos.map(logo => (
                                    <span
                                        key={logo.name}
                                        title={logo.name}
                                        className={
                                            "-ml-1 flex size-8 items-center justify-center rounded-full md:size-6.5"
                                            + " border border-border bg-background shadow-xs"
                                            + " first:ml-0 [&_svg]:size-5 md:[&_svg]:size-4"
                                        }
                                    >
                                        {logo.icon}
                                        <span className="sr-only">{logo.name}</span>
                                    </span>
                                ))}
                            </span>
                        )}
                    </li>
                ))}
            </ul>
            {promo && (
                <div
                    className={
                        "mt-4 flex w-full flex-col items-stretch gap-1 self-start rounded-xl bg-muted p-1.25 pb-1.5"
                        + " text-center text-base text-muted-foreground md:text-sm"
                    }
                >
                    <span className="flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-2 py-1.5 shadow-xs">
                        <span
                            aria-hidden="true"
                            className={
                                "size-4.5 shrink-0 bg-primary mask-[url(/assets/culio-logo-icon.svg)]"
                                + " mask-size-[165%] mask-center mask-no-repeat"
                            }
                        />
                        {promo.label}
                    </span>
                    <span className="flex items-center justify-center gap-1 py-1 px-1">
                        {promo.note}
                    </span>
                </div>
            )}
            {details && (
                <p className={cn("mt-4 text-xs leading-relaxed", muted)}>
                    {details}
                </p>
            )}
        </motion.article>
    )
}
