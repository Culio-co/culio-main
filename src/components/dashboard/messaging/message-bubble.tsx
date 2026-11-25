"use client"

import { IconLock, IconPaperclip, IconRefresh } from "@tabler/icons-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { ChannelGlyph } from "./channel-icon"
import { DeliveryState } from "./delivery-state"
import { FAILURE_REASON_LABELS, RETRYABLE_REASONS, type ChannelType, type FailureReason, type MessageStatus } from "./labels"

/** The fields of a `messages` row a bubble needs (a Doc<"messages"> satisfies it). */
export type BubbleMessage = {
    direction: "inbound" | "outbound" | "internal"
    kind: "text" | "template" | "media" | "note" | "system"
    body: string
    status: MessageStatus
    channelType?: ChannelType
    createdAt: number
    failureReason?: FailureReason
    failureDetail?: string
    media?: { mimeType: string; fileName?: string }
}

export type MessageBubbleProps = {
    message: BubbleMessage
    /** e.g. "Rainy Day Promo" or "Lead capture automation", shown above outgoing messages. */
    sourceLabel?: string
    /** Author of an outgoing message or internal note. */
    authorName?: string
    /** Visible "Demo" label for messages on the demo channel (spec §5.7). */
    demo?: boolean
    /** Shown for failed messages with a fixable reason. */
    onRetry?: () => void
    retrying?: boolean
    timeZone?: string
    className?: string
}

function time(at: number, timeZone?: string) {
    return new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", timeZone }).format(at)
}

/** WhatsApp/SMS bubble, internal note or system line. Text is always rendered as text, never HTML. */
export function MessageBubble({ message, sourceLabel, authorName, demo, onRetry, retrying, timeZone, className }: MessageBubbleProps) {
    if (message.kind === "system") {
        return (
            <div className={cn("flex justify-center py-1", className)} role="note">
                <span className="max-w-[80%] text-center text-xs text-muted-foreground">{message.body} · {time(message.createdAt, timeZone)}</span>
            </div>
        )
    }
    const note = message.direction === "internal"
    const outgoing = message.direction === "outbound"
    const failed = message.status === "failed"
    const canRetry = failed && !!onRetry && !!message.failureReason && RETRYABLE_REASONS.includes(message.failureReason)
    return (
        <div className={cn("flex w-full", outgoing || note ? "justify-end" : "justify-start", className)}>
            <div className="flex max-w-[min(85%,36rem)] flex-col gap-1">
                {(sourceLabel || (note && authorName)) && (
                    <span className={cn("text-xs text-muted-foreground", (outgoing || note) && "self-end")}>
                        {note ? `${authorName} · internal note` : sourceLabel}
                    </span>
                )}
                <div
                    className={cn(
                        "border px-3 py-2 text-sm",
                        note && "border-dashed border-border bg-muted text-foreground",
                        outgoing && !note && "border-primary/20 bg-primary/10 text-foreground",
                        !outgoing && !note && "border-border bg-card text-card-foreground",
                        failed && "border-destructive/40",
                    )}
                >
                    {note && (
                        <span className="mb-1 flex items-center gap-1 text-xs text-muted-foreground">
                            <IconLock className="size-3" aria-hidden stroke={1.75} /> Only your team can see this
                        </span>
                    )}
                    {message.media && (
                        <span className="mb-1 flex items-center gap-1 text-xs text-muted-foreground">
                            <IconPaperclip className="size-3" aria-hidden stroke={1.75} /> {message.media.fileName ?? message.media.mimeType}
                        </span>
                    )}
                    {message.body && <p className="whitespace-pre-wrap break-words">{message.body}</p>}
                    <span className="mt-1 flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
                        {demo && <span className="border border-border px-1 text-[10px] uppercase tracking-wide">Demo</span>}
                        {message.channelType && <ChannelGlyph channel={message.channelType} />}
                        <time dateTime={new Date(message.createdAt).toISOString()}>{time(message.createdAt, timeZone)}</time>
                        {outgoing && <DeliveryState status={message.status} failureReason={message.failureReason} />}
                    </span>
                </div>
                {failed && (
                    <div className="flex items-center justify-end gap-2 text-xs text-destructive" role="status">
                        <span>
                            Not delivered{message.failureReason ? `: ${FAILURE_REASON_LABELS[message.failureReason]}` : ""}
                        </span>
                        {canRetry && (
                            <Button type="button" variant="ghost" size="xs" onClick={onRetry} disabled={retrying}>
                                <IconRefresh data-icon="inline-start" aria-hidden /> Retry
                            </Button>
                        )}
                    </div>
                )}
            </div>
        </div>
    )
}
