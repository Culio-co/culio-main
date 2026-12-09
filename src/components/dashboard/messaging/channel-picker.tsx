"use client"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import { ChannelGlyph } from "./channel-icon"
import { CHANNEL_LABELS, type ChannelType } from "./labels"

export type ChannelOption = {
    type: ChannelType
    /** A connected channel of this type exists. */
    connected: boolean
    demo?: boolean
    /** Why this option can't be chosen (e.g. "The contact opted out of SMS"). Shown instead of the option being silently hidden. */
    disabledReason?: string
}

export type ChannelPickerProps = {
    value: ChannelType | null
    onChange: (value: ChannelType) => void
    options: ChannelOption[]
    label?: string
    className?: string
}

/**
 * WhatsApp / SMS switch for the composer and campaign builder. Controlled and data-free: the
 * caller passes channel availability (from the workspace's channels) until the kit's data hooks land.
 */
export function ChannelPicker({ value, onChange, options, label = "Channel", className }: ChannelPickerProps) {
    const reasons = options.map(option => option.disabledReason ?? (option.connected ? undefined : `${CHANNEL_LABELS[option.type]} isn't connected`))
    return (
        <div className={cn("flex flex-col gap-1", className)}>
            <ToggleGroup
                size="sm"
                spacing={1}
                aria-label={label}
                className="gap-0.5 rounded-lg bg-muted p-0.5"
                value={value ? [value] : []}
                onValueChange={next => { if (next[0]) onChange(next[0] as ChannelType) }}
            >
                {options.map((option, index) => (
                    <ToggleGroupItem
                        key={option.type}
                        value={option.type}
                        disabled={!!reasons[index]}
                        title={reasons[index]}
                        aria-label={reasons[index] ? `${CHANNEL_LABELS[option.type]} (unavailable: ${reasons[index]})` : CHANNEL_LABELS[option.type]}
                        className="h-7 gap-1.5 rounded-md px-3 text-xs font-medium text-muted-foreground hover:bg-transparent hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs dark:aria-pressed:bg-input/50"
                    >
                        <ChannelGlyph channel={option.type} />
                        {CHANNEL_LABELS[option.type]}
                        {option.demo && <span className="text-[10px] uppercase text-muted-foreground">Demo</span>}
                    </ToggleGroupItem>
                ))}
            </ToggleGroup>
            {reasons.some(Boolean) && (
                <p className="text-xs text-muted-foreground">
                    {options.map((option, index) => reasons[index] && <span key={option.type} className="block">{CHANNEL_LABELS[option.type]}: {reasons[index]}</span>)}
                </p>
            )}
        </div>
    )
}
