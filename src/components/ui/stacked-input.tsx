import { useId, type ComponentPropsWithRef, type ReactNode, type Ref } from "react"

import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

export const stackedFieldClassName =
    "group/stacked-field min-w-0 -space-y-1 rounded-xl border border-input px-3 py-1.75 " +
    "[--field-fill:color-mix(in_oklab,var(--card)_88%,var(--primary))] " +
    "focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/50"

export const stackedFieldLabelClassName =
    "block text-sm group-focus-within/stacked-field:text-muted-foreground group-data-popup-open/stacked-field:text-muted-foreground"

export function StackedInput({
    id,
    name,
    label,
    leading,
    action,
    containerRef,
    rowClassName,
    className,
    placeholder,
    ...props
}: ComponentPropsWithRef<"input"> & {
    label: ReactNode
    leading?: ReactNode
    action?: ReactNode
    containerRef?: Ref<HTMLDivElement>
    rowClassName?: string
}) {
    const generatedId = useId()
    const inputId = id ?? name ?? generatedId

    return (
        <div
            ref={containerRef}
            className={cn(
                stackedFieldClassName,
                "has-[input[data-slot=input]:is(:autofill,:not(:placeholder-shown))]:border-primary/40",
                "has-[input[data-slot=input]:is(:autofill,:not(:placeholder-shown))]:bg-(--field-fill)",
                "has-[input[data-slot=input]:disabled]:opacity-50",
            )}
        >
            <label htmlFor={inputId} className={stackedFieldLabelClassName}>{label}</label>
            <div className={cn("flex items-center gap-2 pt-0.5 text-sm", rowClassName)}>
                {leading}
                <Input
                    {...props}
                    id={inputId}
                    name={name}
                    placeholder={placeholder || " "}
                    className={cn(
                        "peer/stacked-input h-auto flex-1 border-0 bg-transparent p-0 text-sm select-text",
                        "focus-visible:bg-transparent focus-visible:ring-0 aria-invalid:ring-0 dark:bg-transparent",
                        "disabled:bg-transparent disabled:opacity-100 dark:disabled:bg-transparent",
                        "autofill:shadow-[inset_0_0_0_1000px_var(--field-fill)] autofill:[-webkit-text-fill-color:var(--card-foreground)]",
                        className,
                    )}
                />
                {action}
            </div>
        </div>
    )
}
