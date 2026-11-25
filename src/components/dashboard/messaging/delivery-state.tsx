import { IconAlertCircle, IconCheck, IconChecks, IconClock } from "@tabler/icons-react"
import { cn } from "@/lib/utils"
import { DELIVERY_LABELS, FAILURE_REASON_LABELS, type FailureReason, type MessageStatus } from "./labels"

export type DeliveryStateProps = {
    status: MessageStatus
    failureReason?: FailureReason
    /** Show the text label next to the icon (the label is always available to screen readers). */
    showLabel?: boolean
    className?: string
}

/** Delivery ticks for outgoing messages: clock (queued/sending), ✓ sent, ✓✓ delivered, blue ✓✓ read, ⚠ failed. */
export function DeliveryState({ status, failureReason, showLabel = false, className }: DeliveryStateProps) {
    if (status === "received" || status === "note") return null
    const label = status === "failed" && failureReason ? `${DELIVERY_LABELS.failed}: ${FAILURE_REASON_LABELS[failureReason]}` : DELIVERY_LABELS[status]
    const Icon = status === "failed" ? IconAlertCircle : status === "delivered" || status === "read" ? IconChecks : status === "sent" ? IconCheck : IconClock
    return (
        <span
            className={cn(
                "inline-flex items-center gap-1 text-xs",
                status === "failed" ? "text-destructive" : status === "read" ? "text-info" : "text-muted-foreground",
                className,
            )}
            title={label}
        >
            <Icon className="size-3.5 shrink-0" aria-hidden stroke={1.75} />
            {showLabel ? <span>{label}</span> : <span className="sr-only">{label}</span>}
        </span>
    )
}
