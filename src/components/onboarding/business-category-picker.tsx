"use client"

import { AnimatePresence, motion, useReducedMotion } from "motion/react"

import { industryFor } from "./industry-design"

export default function BusinessCategoryPicker({
    categories,
    category,
    subcategory,
    onChange,
}: {
    categories: string[]
    category: string
    subcategory: string
    onChange: (category: string, subcategory: string) => void
}) {
    const reduceMotion = useReducedMotion()
    const duration = reduceMotion ? 0 : 0.3
    return (
        <fieldset className="mt-4 border-t border-dashed border-border pt-4 sm:mt-3 sm:pt-3">
            <legend className="sr-only">Business category (required)</legend>
            <div className="mb-2 flex items-center justify-between gap-3">
                <p className="text-xs sm:text-[clamp(9px,0.85vw,12px)]">
                    What kind of business are you?{" "}
                    <span aria-hidden="true" className="text-primary">
                        *
                    </span>
                </p>
                {category && (
                    <button
                        type="button"
                        onClick={() => onChange("", "")}
                        className="shrink-0 cursor-pointer text-[10px] text-muted-foreground
                                   hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
                    >
                        Change category
                    </button>
                )}
            </div>
            <motion.div
                layout
                className="relative flex flex-wrap gap-2"
                transition={{ duration }}
            >
                <AnimatePresence initial={false} mode="popLayout">
                    {categories
                        .filter((item) => !category || item === category)
                        .map((item) => (
                            <motion.button
                                layout="position"
                                key={item}
                                type="button"
                                initial={false}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.96 }}
                                transition={{ duration, ease: "easeOut" }}
                                aria-pressed={category === item}
                                onClick={() => onChange(category === item ? "" : item, "")}
                                className="flex min-h-9 cursor-pointer items-center gap-2 rounded-[10px] border
                                           border-border bg-card px-3 py-2 text-xs leading-snug text-muted-foreground
                                           focus-visible:outline-2 focus-visible:outline-primary aria-pressed:border-primary
                                           aria-pressed:bg-primary/5 aria-pressed:text-foreground
                                           aria-[pressed=false]:hover:border-neutral aria-[pressed=false]:hover:bg-surface"
                            >
                                {item}
                            </motion.button>
                        ))}
                </AnimatePresence>
            </motion.div>
            <AnimatePresence initial={false}>
                {category && (
                    <motion.div
                        key={category}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration, ease: "easeOut" }}
                        className="overflow-hidden"
                    >
                        <p className="mt-4 mb-2 text-[11px] text-muted-foreground">
                            Choose a subcategory
                        </p>
                        <div
                            role="group"
                            aria-label={`${category} subcategories`}
                            className="flex flex-wrap gap-2 pb-0.5"
                        >
                            {industryFor(category).subcategories.map((item) => (
                                <button
                                    key={item}
                                    type="button"
                                    aria-pressed={subcategory === item}
                                    onClick={() =>
                                        onChange(category, subcategory === item ? "" : item)
                                    }
                                    className="flex min-h-9 cursor-pointer items-center gap-2 rounded-[10px] border
                                               border-border bg-muted px-3 py-2 text-xs leading-snug text-muted-foreground
                                               transition-colors focus-visible:outline-2 focus-visible:outline-primary
                                               aria-pressed:border-foreground aria-pressed:bg-foreground
                                               aria-pressed:text-background aria-[pressed=false]:hover:border-neutral
                                               aria-[pressed=false]:hover:bg-border"
                                >
                                    {item}
                                </button>
                            ))}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </fieldset>
    )
}
