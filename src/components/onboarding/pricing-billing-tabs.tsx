import { useId } from "react"
import { motion, useReducedMotion } from "motion/react"
import type { CoreBillingPeriod } from "../../../convex/lib/billing"
import { cn } from "@/lib/utils"

type PricingBillingTabsProps = {
    period: CoreBillingPeriod
    disabled: boolean
    yearlyDiscount?: number
    fiveYearDiscount?: number
    onChange: (period: CoreBillingPeriod) => void
}

export function PricingBillingTabs({
    period,
    disabled,
    yearlyDiscount,
    fiveYearDiscount,
    onChange,
}: PricingBillingTabsProps) {
    const id = useId()
    const reduced = useReducedMotion()
    const options = [
        { value: "monthly", label: "Monthly" },
        { value: "annual", label: "Yearly", discount: yearlyDiscount },
        { value: "five-year", label: "5 years", discount: fiveYearDiscount },
    ] as const

    return (
        <fieldset
            disabled={disabled}
            className="mx-auto mt-6 flex w-fit max-w-full items-center rounded-[10px] bg-muted/50 p-1 ring ring-border/50 dark:bg-background"
        >
            <legend className="sr-only">Billing period</legend>
            {options.map(option => {
                const active = period === option.value
                const discount = "discount" in option ? option.discount : undefined
                const badgeId = id + option.value

                return (
                    <label
                        key={option.value}
                        className={cn(
                            "relative flex h-8 cursor-pointer items-center justify-center gap-1",
                            "whitespace-nowrap rounded-lg px-2 text-sm leading-none font-medium text-foreground",
                            "transition-[opacity,filter] duration-200 ease-in-out has-disabled:cursor-wait",
                            "has-focus-visible:outline-2 has-focus-visible:outline-ring",
                            active ? "opacity-100" : "opacity-65 grayscale hover:opacity-85",
                        )}
                    >
                        <input
                            type="radio"
                            name={id}
                            checked={active}
                            onChange={() => onChange(option.value)}
                            aria-label={option.label}
                            aria-describedby={discount ? badgeId : undefined}
                            className="sr-only"
                        />
                        {active && (
                            <motion.span
                                aria-hidden="true"
                                layoutId={id + "-billing-pill"}
                                transition={{
                                    type: "tween",
                                    duration: reduced ? 0 : 0.2,
                                    ease: "easeInOut",
                                }}
                                className="absolute inset-0 rounded-lg bg-background shadow-sm dark:bg-muted"
                            />
                        )}
                        <span className="relative">{option.label}</span>
                        {discount && (
                            <span
                                id={badgeId}
                                className="relative inline-flex h-4.5 items-center rounded-md bg-primary/15 px-1 text-xs leading-none text-primary"
                            >
                                {discount}% off
                            </span>
                        )}
                    </label>
                )
            })}
        </fieldset>
    )
}
