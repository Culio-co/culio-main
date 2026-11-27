import { IconEye, IconEyeOff } from "@tabler/icons-react"
import type { ComponentPropsWithoutRef, ReactNode } from "react"

import { cn } from "@/lib/utils"

type AuthFieldProps = ComponentPropsWithoutRef<"input"> & {
    name: string
    label: string
    action?: ReactNode
}

export function AuthField({
    name,
    id = name,
    label,
    action,
    className,
    ...props
}: AuthFieldProps) {
    return (
        <div className="rounded-xl border border-input px-3 py-2 focus-within:border-primary">
            <label htmlFor={id} className="block text-xs">
                {label}
            </label>
            <div className="flex items-center gap-2">
                <input
                    {...props}
                    id={id}
                    name={name}
                    className={cn(
                        "mt-0.5 min-w-0 flex-1 bg-transparent text-sm outline-none select-text",
                        "placeholder:text-muted-foreground",
                        className,
                    )}
                />
                {action}
            </div>
        </div>
    )
}

export function PasswordToggle({
    visible,
    onToggle,
    label,
}: {
    visible: boolean
    onToggle: () => void
    label: string
}) {
    return (
        <button
            type="button"
            aria-label={label}
            aria-pressed={visible}
            onClick={onToggle}
            className="cursor-pointer rounded p-1 text-muted-foreground
                       focus-visible:outline-2 focus-visible:outline-primary"
        >
            {visible ? <IconEyeOff size={16} /> : <IconEye size={16} />}
        </button>
    )
}
