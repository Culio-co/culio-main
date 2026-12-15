"use client"

import { useMemo } from "react"
import { smsSegments } from "../../../../convex/lib/sms"
import { renderMessage, SAMPLE_VARIABLES } from "../../../../convex/lib/render"
import { cn } from "@/lib/utils"
import { Skeleton } from "@/components/ui/skeleton"
import { LineSkeleton } from "@/components/dashboard/kit/states"
import { ChannelGlyph } from "./channel-icon"
import { CHANNEL_LABELS, type ChannelType } from "./labels"

export const WHATSAPP_BODY_LIMIT = 1_024

export type PhonePreviewProps = {
    channel: ChannelType
    /** Message body with `{{variables}}`; rendered with `vars` (falling back to sample values). */
    body: string
    vars?: Record<string, string>
    /** Shown as the chat title (business display name or SMS sender). */
    senderName: string
    footer?: string
    buttons?: Array<{ type: "quick_reply" | "url" | "call"; text: string }>
    /** e.g. "Approved", "Pending approval" (WhatsApp templates). */
    templateStatus?: string
    className?: string
}

/** Device mock with the rendered message plus live counters: characters for WhatsApp; characters, encoding and segments for SMS. */
export function PhonePreview({ channel, body, vars, senderName, footer, buttons = [], templateStatus, className }: PhonePreviewProps) {
    const rendered = useMemo(() => renderMessage(body, { ...SAMPLE_VARIABLES, ...vars }), [body, vars])
    const fullText = footer ? `${rendered}\n\n${footer}` : rendered
    const sms = useMemo(() => smsSegments(fullText), [fullText])
    const tooLong = channel === "whatsapp" && rendered.length > WHATSAPP_BODY_LIMIT
    return (
        <figure className={cn("flex w-full max-w-xs flex-col gap-2", className)} aria-label={`${CHANNEL_LABELS[channel]} preview`}>
            <div className="overflow-hidden rounded-[2rem] border-4 border-foreground/80 bg-card shadow-sm">
                <div className="flex items-center gap-2 border-b border-edge bg-muted/60 px-4 py-3">
                    <ChannelGlyph channel={channel} className="size-4" />
                    <span className="truncate text-sm font-medium">{senderName}</span>
                </div>
                <div className="flex min-h-64 flex-col justify-end gap-1 bg-sidebar p-3">
                    <div className={cn("max-w-[90%] self-start rounded-2xl rounded-bl-md border bg-card px-3.5 py-2.5 text-sm shadow-xs", channel === "whatsapp" ? "border-success/30" : "border-edge")}>
                        <p className="whitespace-pre-wrap break-words">{rendered || <span className="text-muted-foreground">Your message will appear here.</span>}</p>
                        {footer && <p className="mt-2 text-xs text-muted-foreground">{footer}</p>}
                    </div>
                    {channel === "whatsapp" && buttons.length > 0 && (
                        <div className="flex max-w-[90%] flex-col gap-1">
                            {buttons.map((button, index) => (
                                <span key={index} className="rounded-xl border border-edge bg-card px-3 py-1.5 text-center text-sm font-medium text-info shadow-xs">{button.text}</span>
                            ))}
                        </div>
                    )}
                </div>
            </div>
            <figcaption className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-live="polite">
                {channel === "sms" ? (
                    <>
                        <span>{sms.length} characters · {sms.encoding}</span>
                        <span className={cn(sms.segments > 3 && "text-destructive")}>{sms.segments} {sms.segments === 1 ? "segment" : "segments"}</span>
                    </>
                ) : (
                    <>
                        <span className={cn(tooLong && "text-destructive")}>{rendered.length} / {WHATSAPP_BODY_LIMIT} characters</span>
                        {templateStatus && <span>{templateStatus}</span>}
                    </>
                )}
            </figcaption>
        </figure>
    )
}

/** PhonePreview's frame while the message it will show is still loading. */
export function PhonePreviewSkeleton({ className }: { className?: string }) {
    return (
        <div aria-hidden className={cn("flex w-full max-w-xs flex-col gap-2", className)}>
            <div className="overflow-hidden rounded-[2rem] border-4 border-foreground/80 bg-card shadow-sm">
                <div className="flex items-center gap-2 border-b border-edge bg-muted/60 px-4 py-3">
                    <Skeleton className="size-4 rounded-full" />
                    <LineSkeleton className="text-sm" bar="w-24" />
                </div>
                <div className="flex min-h-64 flex-col justify-end gap-1 bg-sidebar p-3">
                    <div className="grid w-3/4 rounded-2xl rounded-bl-md border border-edge bg-card px-3.5 py-2.5 text-sm">
                        <LineSkeleton bar="w-full" /><LineSkeleton bar="w-full" /><LineSkeleton bar="w-2/3" />
                    </div>
                </div>
            </div>
            <LineSkeleton className="text-xs" bar="w-28" />
        </div>
    )
}
