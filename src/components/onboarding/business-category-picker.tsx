"use client"

import { IconX } from "@tabler/icons-react"
import { useRef } from "react"

import { StackedInput } from "@/components/ui/stacked-input"
import { cn } from "@/lib/utils"
import { industryFor, subcategoryMaxLength } from "./industry-design"

const choiceClassName =
    "inline-flex min-h-8 items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-sm " +
    "cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-primary " +
    "hover:border-primary hover:bg-primary/10 hover:text-foreground"

const unselectedChoiceClassName = "border-border bg-card text-muted-foreground"
const selectedChoiceClassName = "border-primary bg-primary/5 text-foreground ring-2 ring-primary/50"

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
    const focusAfterChange = useRef<string | undefined>(undefined)

    function changeCategory(next: string) {
        focusAfterChange.current = next || (categories.includes(category) ? category : categories[0])
        onChange(next, "")
    }

    function focusChoice(button: HTMLButtonElement | null, item: string) {
        if (button && focusAfterChange.current === item) {
            focusAfterChange.current = undefined
            button.focus()
        }
    }

    return (
        <fieldset className="mt-4 border-t border-dashed border-border pt-4">
            <legend className="sr-only">Business category (required)</legend>
            <p className="mb-2 text-sm font-medium">
                What kind of business are you?{" "}
                <span aria-hidden="true" className="text-primary">*</span>
            </p>
            <div
                key={category}
                className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150"
            >
                {category ? (
                    <>
                        <button
                            ref={button => focusChoice(button, category)}
                            type="button"
                            aria-label={`Clear category: ${category}`}
                            onClick={() => changeCategory("")}
                            className={cn(choiceClassName, selectedChoiceClassName)}
                        >
                            {category}
                            <IconX aria-hidden="true" className="size-4 shrink-0" />
                        </button>
                        {category === "Other" ? (
                            <div className="mt-4">
                                <StackedInput
                                    label="Enter subcategory"
                                    name="businessSubcategory"
                                    placeholder="e.g. Pet grooming"
                                    maxLength={subcategoryMaxLength}
                                    value={subcategory}
                                    onChange={event => onChange(category, event.target.value)}
                                />
                            </div>
                        ) : (
                            <>
                                <p className="mt-4 mb-2 text-sm text-foreground font-medium">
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
                                            className={cn(
                                                choiceClassName,
                                                subcategory === item
                                                    ? selectedChoiceClassName
                                                    : unselectedChoiceClassName,
                                            )}
                                        >
                                            {item}
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                    </>
                ) : (
                    <div className="flex flex-wrap gap-2">
                        {categories.map(item => (
                            <button
                                key={item}
                                ref={button => focusChoice(button, item)}
                                type="button"
                                onClick={() => changeCategory(item)}
                                className={cn(choiceClassName, unselectedChoiceClassName)}
                            >
                                {item}
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </fieldset>
    )
}
