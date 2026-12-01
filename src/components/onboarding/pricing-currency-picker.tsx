"use client"

import {
    currencyCodes,
    displayCurrencies,
    type DisplayCurrency,
} from "@/lib/activation-currency"
import { cn } from "@/lib/utils"
import { IconChevronUp } from "@tabler/icons-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import Image from "next/image"
import { useEffect, useId, useRef, useState } from "react"

function CurrencyFlag({ currency }: { currency: DisplayCurrency }) {
    return (
        <Image
            src={displayCurrencies[currency].flagSrc}
            alt=""
            width={24}
            height={16}
            loading="eager"
            className="h-4 w-6 shrink-0 rounded-md"
        />
    )
}

type PricingCurrencyPickerProps = {
    currency: DisplayCurrency
    disabled: boolean
    placement?: "above" | "below"
    onChange: (currency: DisplayCurrency) => void
}

export function PricingCurrencyPicker({
    currency,
    disabled,
    placement = "above",
    onChange,
}: PricingCurrencyPickerProps) {
    const [open, setOpen] = useState(false)
    const root = useRef<HTMLDivElement>(null)
    const trigger = useRef<HTMLButtonElement>(null)
    const id = useId()
    const reduced = useReducedMotion()

    useEffect(() => {
        if (!open) return

        root.current
            ?.querySelector<HTMLButtonElement>('[role="option"][aria-selected="true"]')
            ?.focus({ preventScroll: true })

        function outside(event: PointerEvent) {
            if (!root.current?.contains(event.target as Node)) setOpen(false)
        }

        document.addEventListener("pointerdown", outside)
        return () => document.removeEventListener("pointerdown", outside)
    }, [open])

    function select(code: DisplayCurrency) {
        onChange(code)
        setOpen(false)
        trigger.current?.focus()
    }

    return (
        <div
            ref={root}
            className="relative"
            onBlur={event => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
                    setOpen(false)
                }
            }}
            onKeyDown={event => {
                if (!open) return

                if (event.key === "Escape") {
                    event.preventDefault()
                    setOpen(false)
                    trigger.current?.focus()
                    return
                }

                if (event.key === "Tab") {
                    setOpen(false)
                    return
                }

                if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return

                const buttons = Array.from(
                    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'),
                )
                if (!buttons.length) return

                event.preventDefault()
                const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
                const next = event.key === "ArrowDown"
                    ? (current + 1) % buttons.length
                    : (current <= 0 ? buttons.length : current) - 1
                buttons[next].focus()
            }}
        >
            <button
                ref={trigger}
                type="button"
                aria-label="Select currency"
                aria-expanded={open}
                aria-haspopup="listbox"
                aria-controls={open ? id : undefined}
                disabled={disabled}
                onClick={() => setOpen(!open)}
                className={
                    "relative flex pl-1.75 pr-2 h-7.5 items-center justify-center gap-1 rounded-xl"
                    + " text-sm font-medium text-muted-foreground ring-1 ring-border"
                    + " focus-visible:outline-2 focus-visible:outline-primary"
                }
            >
                <CurrencyFlag currency={currency} />
                <span className="pr-3 pl-1">Currency {currency}</span>
                <IconChevronUp
                    className={cn(
                        "size-4 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
                        !open && "rotate-180",
                    )}
                />
            </button>
            <AnimatePresence initial={false}>
                {open && (
                    <motion.div
                        initial={reduced ? false : { opacity: 0, y: placement === "below" ? -6 : 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: reduced ? 0 : 0.22 }}
                        className={cn(
                            "absolute left-1/2 z-30 w-72 max-w-[calc(100vw-3rem)] -translate-x-1/2",
                            "overflow-hidden rounded-xl border bg-background shadow-xl",
                            placement === "below" ? "top-[calc(100%+8px)]" : "bottom-[calc(100%+8px)]",
                        )}
                    >
                        <ul
                            id={id}
                            role="listbox"
                            aria-label="Currencies"
                            className="max-h-64 overflow-auto py-1 px-1"
                        >
                            {currencyCodes.map(code => (
                                <li key={code} role="presentation">
                                    <button
                                        type="button"
                                        role="option"
                                        aria-label={`${code}, ${displayCurrencies[code].name}`}
                                        aria-selected={code === currency}
                                        tabIndex={-1}
                                        onClick={() => select(code)}
                                        className={
                                            "flex w-full items-center gap-2 px-3 py-2 text-left text-sm rounded-lg"
                                            + " hover:bg-muted focus-visible:bg-muted aria-selected:bg-muted"
                                        }
                                    >
                                        <CurrencyFlag currency={code} />
                                        <span className="font-medium">{code}</span>
                                        <span className="ml-auto text-muted-foreground">
                                            {displayCurrencies[code].symbol}
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    )
}
