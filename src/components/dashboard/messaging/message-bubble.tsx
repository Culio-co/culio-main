"use client"

import { IconLock, IconPaperclip, IconRefresh, IconSpeakerphone } from "@tabler/icons-react"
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
                <span className="max-w-[80%] rounded-full bg-muted px-2.5 py-0.5 text-center text-xs text-muted-foreground">{message.body} · {time(message.createdAt, timeZone)}</span>
            </div>
        )
    }
    const note = message.direction === "internal"
    const outgoing = message.direction === "outbound"
    const failed = message.status === "failed"
    const canRetry = failed && !!onRetry && !!message.failureReason && RETRYABLE_REASONS.includes(message.failureReason)
    const stamp = <time dateTime={new Date(message.createdAt).toISOString()}>{time(message.createdAt, timeZone)}</time>

    if (note) {
        return (
            <div className={cn("flex w-full", className)}>
                <div className="w-full min-w-0 rounded-xl border border-edge bg-card px-3.5 py-2.5 text-sm shadow-xs">
                    <div className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <IconLock className="size-3.5 shrink-0" aria-hidden stroke={1.75} />
                        <span className="min-w-0 flex-1 truncate font-medium">{authorName ? `${authorName} · internal note` : "Internal note"}</span>
                        <span className="sr-only">Only your team can see this.</span>
                        {demo && <DemoLabel />}
                        {stamp}
                    </div>
                    {message.media && <Attachment media={message.media} />}
                    {message.body && <p className="whitespace-pre-wrap break-words text-foreground">{message.body}</p>}
                </div>
            </div>
        )
    }

    const solid = outgoing && !failed
    return (
        <div className={cn("flex w-full", outgoing ? "justify-end" : "justify-start", className)}>
            <div className={cn("flex max-w-[min(85%,36rem)] flex-col gap-1", outgoing ? "items-end" : "items-start")}>
                {sourceLabel && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <IconSpeakerphone className="size-3.5 shrink-0" aria-hidden stroke={1.75} /> {sourceLabel}
                    </span>
                )}
                <div
                    className={cn(
                        "rounded-2xl px-3.5 py-2.5 text-sm",
                        solid && "rounded-br-md bg-primary text-primary-foreground",
                        outgoing && failed && "rounded-br-md bg-destructive/5 text-foreground ring-1 ring-destructive/30 ring-inset",
                        !outgoing && "rounded-bl-md bg-muted text-foreground",
                    )}
                >
                    {message.media && <Attachment media={message.media} />}
                    {message.body && <p className="whitespace-pre-wrap break-words">{message.body}</p>}
                    <span className={cn("mt-1 flex items-center justify-end gap-1.5 text-[11px]", solid ? "text-primary-foreground/80" : "text-muted-foreground")}>
                        {demo && <DemoLabel />}
                        {message.channelType && <ChannelGlyph channel={message.channelType} className="size-3" />}
                        {stamp}
                        {outgoing && (
                            <DeliveryState status={message.status} failureReason={message.failureReason}
                                className={cn(solid && (message.status === "read" ? "text-primary-foreground" : "text-primary-foreground/80"))} />
                        )}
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

function DemoLabel() {
    return <span className="rounded-sm px-1 text-[10px] font-medium tracking-wide uppercase ring-1 ring-current/30 ring-inset">Demo</span>
}

function Attachment({ media }: { media: NonNullable<BubbleMessage["media"]> }) {
    return (
        <span className="mb-1 flex items-center gap-1 text-xs opacity-80">
            <IconPaperclip className="size-3.5 shrink-0" aria-hidden stroke={1.75} /> {media.fileName ?? media.mimeType}
        </span>
    )
}
