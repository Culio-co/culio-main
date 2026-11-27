"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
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
        <div className="grid gap-1">
            <div className="flex items-center justify-between gap-2">
                {label ? <span className="text-sm font-medium">{label}</span> : <span />}
                <Button size="sm" variant="ghost" onClick={() => copy(code)}>Copy</Button>
            </div>
            <pre className="max-h-80 overflow-auto rounded-md border bg-muted p-3 text-xs leading-relaxed"><code>{code}</code></pre>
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
                        <Button variant="outline" onClick={() => { if (secret) { copy(secret); setCopied(true) } }}>{copied ? "Copied" : "Copy"}</Button>
                        <Button onClick={() => { setCopied(false); onClose() }}>Done</Button>
                    </DialogFooter>
                }
            >
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
                <code className="block break-all rounded-md border bg-muted p-3 text-sm">{secret}</code>
                <p className="text-xs text-muted-foreground">You won&apos;t be able to see it again. Store it somewhere safe, such as your password manager.</p>
            </DialogContent>
        </Dialog>
    )
}
