import { Select } from "@base-ui/react/select"
import { IconCheck, IconChevronDown } from "@tabler/icons-react"
import type { ReactNode } from "react"

import { stackedFieldClassName, stackedFieldLabelClassName } from "@/components/ui/stacked-input"
import { cn } from "@/lib/utils"

export { StackedInput as BusinessField } from "@/components/ui/stacked-input"

export function BusinessSelectTrigger({ label, children }: { label: string; children: ReactNode }) {
    return (
        <Select.Trigger
            aria-label={label}
            className={cn(
                stackedFieldClassName,
                "block w-full cursor-pointer text-left outline-none disabled:cursor-default disabled:opacity-50",
                "not-data-placeholder:border-primary not-data-placeholder:bg-(--field-fill)",
                "data-popup-open:border-primary data-popup-open:ring-2 data-popup-open:ring-primary/50",
            )}
        >
            <span className={stackedFieldLabelClassName}>{label}</span>
            <span className="flex items-center justify-between gap-2 pt-0.5 text-sm">
                {children}
                <Select.Icon>
                    <IconChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-popup-open/stacked-field:rotate-180" />
                </Select.Icon>
            </span>
        </Select.Trigger>
    )
}

export function BusinessSelectOptions({
    className,
    children,
    anchor,
    collisionAvoidance,
    "data-slot": slot,
}: Pick<Select.Positioner.Props, "anchor" | "collisionAvoidance"> & {
    className?: string
    children: ReactNode
    "data-slot"?: string
}) {
    return (
        <Select.Portal>
            <Select.Positioner
                anchor={anchor}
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
                        "max-h-[min(12rem,var(--available-height))] w-(--anchor-width) max-w-(--available-width)",
                        "overflow-y-auto rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-md shadow-foreground/10 outline-none",
                        className,
                    )}
                >
                    <Select.List>{children}</Select.List>
                </Select.Popup>
            </Select.Positioner>
        </Select.Portal>
    )
}

export function BusinessSelectItem({
    children,
    leading,
    trailing,
    className,
    ...props
}: Omit<Select.Item.Props, "className"> & {
    leading?: ReactNode
    trailing?: ReactNode
    className?: string
}) {
    return (
        <Select.Item
            {...props}
            className={cn(
                "flex min-h-8 cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-sm outline-none",
                "[&[data-highlighted]:not([data-selected])]:bg-accent [&[data-highlighted]:not([data-selected])]:text-accent-foreground",
                "data-[selected]:bg-primary/10 data-[selected]:text-primary",
                className,
            )}
        >
            {leading}
            <Select.ItemText className="min-w-0 flex-1 truncate">{children}</Select.ItemText>
            {trailing ?? (
                <Select.ItemIndicator className="shrink-0">
                    <IconCheck aria-hidden="true" className="size-3.5" />
                </Select.ItemIndicator>
            )}
        </Select.Item>
    )
}
