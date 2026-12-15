"use client"

import { useState } from "react"
import { IconCopy } from "@tabler/icons-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { ButtonSkeleton, LineSkeleton } from "@/components/dashboard/kit"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"

export const EVENT_LABELS: Record<string, string> = {
    "contact.created": "New contact", "enquiry.created": "New enquiry or lead", "message.inbound": "Customer message",
    "conversion.recorded": "Conversion recorded", "campaign.completed": "Campaign finished", "contact.opted_out": "Contact opted out", test: "Test event",
}

export const SCOPE_LABELS: Record<string, string> = {
    "contacts:write": "Create and update contacts", "messages:write": "Send messages and enrol contacts in automations", "events:read": "Read events",
}

export function copy(text: string, what = "Copied") {
    void navigator.clipboard.writeText(text).then(() => toast.success(what), () => toast.error("Couldn't copy. Select the text and copy it instead."))
}

export function CodeBlock({ code, label }: { code: string; label?: string }) {
    return (
        <div className="grid min-w-0 overflow-hidden rounded-xl border border-edge bg-muted/40">
            <div className="flex min-h-9 items-center justify-between gap-2 border-b border-edge bg-card py-1 pr-1 pl-3">
                {label ? <span className="min-w-0 truncate text-xs font-medium">{label}</span> : <span />}
                <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => copy(code)}><IconCopy aria-hidden />Copy</Button>
            </div>
            <pre className="max-h-80 overflow-auto p-3 font-mono text-xs leading-relaxed"><code>{code}</code></pre>
        </div>
    )
}

/** `CodeBlock` before its code is known: the real label and as many lines as the code will have (the box stops growing at its max height). */
export function CodeBlockSkeleton({ label, lines }: { label?: string; lines: number }) {
    return (
        <div aria-hidden className="grid min-w-0 overflow-hidden rounded-xl border border-edge bg-muted/40">
            <div className="flex min-h-9 items-center justify-between gap-2 border-b border-edge bg-card py-1 pr-1 pl-3">
                {label ? <span className="min-w-0 truncate text-xs font-medium">{label}</span> : <span />}
                <ButtonSkeleton size="sm" className="w-16" />
            </div>
            <div className="max-h-80 overflow-hidden p-3 font-mono text-xs leading-relaxed">
                {Array.from({ length: lines }, (_, index) => <LineSkeleton key={index} bar={["w-3/4", "w-full", "w-1/2", "w-2/3"][index % 4]} />)}
            </div>
        </div>
    )
}

/** Shows a secret exactly once, with a copy button and a warning. */
export function SecretDialog({ secret, title, description, onClose }: { secret: string | null; title: string; description: string; onClose: () => void }) {
    const [copied, setCopied] = useState(false)
    return (
        <Dialog open={secret !== null} onOpenChange={open => { if (!open) { setCopied(false); onClose() } }}>
            <DialogContent
                className="sm:max-w-lg"
                footer={
                    <DialogFooter>
                        <Button size="md" variant="outline" onClick={() => { if (secret) { copy(secret); setCopied(true) } }}><IconCopy aria-hidden />{copied ? "Copied" : "Copy"}</Button>
                        <Button size="md" onClick={() => { setCopied(false); onClose() }}>Done</Button>
                    </DialogFooter>
                }
            >
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
                <code className="block rounded-xl border border-edge bg-muted/50 p-3 font-mono text-sm break-all">{secret}</code>
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">You won&apos;t be able to see it again. Store it somewhere safe, such as your password manager.</p>
            </DialogContent>
        </Dialog>
    )
}
