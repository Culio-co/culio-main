import { Select } from "@base-ui/react/select"
import { IconChevronDown } from "@tabler/icons-react"
import type { ComponentPropsWithoutRef, ReactNode } from "react"

import { cn } from "@/lib/utils"

type BusinessFieldProps = Omit<ComponentPropsWithoutRef<"input">, "className"> & {
    label: ReactNode
    prefixText?: string
}

export function BusinessField({
    label,
    prefixText,
    disabled,
    ...inputProps
}: BusinessFieldProps) {
    return (
        <label
            className={cn(
                "block min-w-0 rounded-[10px] border border-input bg-card px-3 py-2",
                "transition-colors focus-within:border-primary",
                "sm:px-[clamp(7px,0.9vw,12px)] sm:py-[clamp(4px,0.5vw,8px)]",
                disabled && "bg-surface opacity-50",
            )}
        >
            <span className="block text-[11px] sm:text-[clamp(8px,0.8vw,11px)] sm:leading-tight">
                {label}
            </span>
            <span
                className="mt-0.5 flex items-center gap-1 text-[13px] leading-5 text-foreground
                           sm:text-[clamp(10px,0.95vw,13px)] sm:leading-[1.35]"
            >
                {prefixText}
                <input
                    {...inputProps}
                    disabled={disabled}
                    className="w-full min-w-0 flex-1 bg-transparent outline-none select-text
                               placeholder:text-muted-foreground disabled:opacity-60"
                />
            </span>
        </label>
    )
}

export function BusinessSelectTrigger({
    label,
    children,
}: {
    label: string
    children: ReactNode
}) {
    return (
        <Select.Trigger
            aria-label={label}
            className="group block w-full min-w-0 cursor-pointer rounded-[10px] border border-input bg-card px-3 py-2
                       text-left transition-colors outline-none focus-visible:border-primary
                       data-popup-open:border-primary sm:px-[clamp(7px,0.9vw,12px)] sm:py-[clamp(4px,0.5vw,8px)]"
        >
            <span className="block text-[11px] sm:text-[clamp(8px,0.8vw,11px)] sm:leading-tight">
                {label}
            </span>
            <span
                className="mt-0.5 flex items-center justify-between gap-1 text-[13px] leading-5 text-foreground
                           sm:text-[clamp(10px,0.95vw,13px)] sm:leading-[1.35]"
            >
                {children}
                <Select.Icon>
                    <IconChevronDown
                        size={13}
                        stroke={1.4}
                        className="shrink-0 text-muted-foreground transition-transform group-data-popup-open:rotate-180"
                    />
                </Select.Icon>
            </span>
        </Select.Trigger>
    )
}

export function BusinessSelectOptions({
    className,
    children,
    collisionAvoidance,
    "data-slot": slot,
}: Pick<Select.Positioner.Props, "collisionAvoidance"> & {
    className: string
    children: ReactNode
    "data-slot"?: string
}) {
    return (
        <Select.Portal>
            <Select.Positioner
                side="bottom"
                align="start"
                sideOffset={6}
                alignItemWithTrigger={false}
                className="z-50"
                collisionAvoidance={collisionAvoidance}
            >
                <Select.Popup
                    data-slot={slot}
                    className={cn(
                        "w-(--anchor-width) overflow-y-auto rounded-[14px] border border-border",
                        "bg-popover p-1.5 text-popover-foreground shadow-[0_8px_28px] shadow-foreground/8 outline-none",
                        className,
                    )}
                >
                    <Select.List>{children}</Select.List>
                </Select.Popup>
            </Select.Positioner>
        </Select.Portal>
    )
}
