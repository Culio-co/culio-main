"use client"

import Link from "next/link"
import { useState } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import type { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { ConfirmDialog, PageBody, PageHeader, PermissionGate, RelativeTime, StatusBadge, useRunAction, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { FormField, LinkButton, Panel } from "@/components/dashboard/messaging/form"

const STEPS = {
    whatsapp: ["Connect your Meta Business account", "Select your WhatsApp Business Account", "Add or select a phone number", "Verify the phone number",
        "Set up your business profile", "Submit templates if needed", "Send a test message"],
    sms: ["Choose your country", "Set a sender name or number", "Confirm the message types you'll send", "Add SMS credits", "Send a test SMS"],
}

/** Spec §7.9 WhatsApp (7 steps) and SMS (5 steps) setup. Until live adapters are enabled, the demo channel is the connect path. */
export function ChannelSetup({ type }: { type: "whatsapp" | "sms" }) {
    const channels = useWorkspaceQuery(api.channels.queries.list, {})
    const overview = useWorkspaceQuery(api.channels.queries.overview, {})
    const { can } = useWorkspace()
    const run = useRunAction()
    const connectDemo = useMutation(api.channels.mutations.connectDemo)
    const setDefault = useMutation(api.channels.mutations.setDefault)
    const disconnect = useMutation(api.channels.mutations.disconnect)
    const sendTest = useMutation(api.channels.mutations.sendTest)
    const { businessId } = useWorkspace()
    const [phone, setPhone] = useState("")
    const [sending, setSending] = useState(false)
    const [confirming, setConfirming] = useState<Id<"channels"> | null>(null)
    const label = type === "whatsapp" ? "WhatsApp" : "SMS"
    const mine = channels?.filter(channel => channel.type === type) ?? []
    const connected = mine.some(channel => channel.status === "connected")

    async function test() {
        setSending(true)
        const result = await run(() => sendTest({ businessId, channelType: type, phone }))
        setSending(false)
        if (result) toast.success(result.demo ? "Test sent on the demo channel. It shows as delivered in a few seconds." : "Test message sent.")
    }

    return (
        <PageBody>
            <PageHeader title={type === "whatsapp" ? "WhatsApp Business" : "SMS"} breadcrumb={<Link className="text-sm text-muted-foreground hover:underline" href="/dashboard/channels">Channels</Link>}
                description={type === "whatsapp" ? "Message customers on WhatsApp with your business name and number." : "Send texts to any phone, with or without WhatsApp."} />
            <Panel title={`Your ${label} channels`}>
                {!channels ? <Skeleton className="h-16" /> : mine.length === 0 ? <p className="text-sm text-muted-foreground">No {label} channel yet.</p> : (
                    <ul className="divide-y">
                        {mine.map(channel => (
                            <li key={channel._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                                <div>
                                    <p className="font-medium">{channel.displayName}{channel.phoneNumber ? ` · ${channel.phoneNumber}` : ""}</p>
                                    <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                                        {channel.demo && <StatusBadge status="demo" />}<StatusBadge status={channel.status} />
                                        {channel.isDefault && <span>Default</span>}
                                        {channel.lastActivityAt && <span>Last activity <RelativeTime at={channel.lastActivityAt} /></span>}
                                        {channel.qualityRating && <span>Quality {channel.qualityRating}</span>}
                                    </p>
                                </div>
                                <PermissionGate permission="channels.manage">
                                    <div className="flex gap-2">
                                        {!channel.isDefault && channel.status === "connected" && (
                                            <Button size="sm" variant="outline" onClick={() => run(() => setDefault({ businessId, channelId: channel._id }))}>Make default</Button>
                                        )}
                                        {channel.status === "connected" ? (
                                            <Button size="sm" variant="ghost" onClick={() => setConfirming(channel._id)}>Disconnect</Button>
                                        ) : channel.demo ? (
                                            <Button size="sm" variant="outline" onClick={() => run(() => connectDemo({ businessId }))}>Reconnect demo</Button>
                                        ) : null}
                                    </div>
                                </PermissionGate>
                            </li>
                        ))}
                    </ul>
                )}
            </Panel>
            <Panel title={`Connect ${label}`} description={type === "whatsapp"
                ? "Connecting your own number uses Meta's embedded signup. It needs a verified Meta Business account and takes a few minutes."
                : "Named senders (3–11 letters or numbers) are usually one-way; customers reply to a phone number sender. Some countries require sender registration."}>
                <ol className="grid gap-2 text-sm">
                    {STEPS[type].map((step, index) => (
                        <li key={step} className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-full border text-xs">{index + 1}</span>{step}</li>
                    ))}
                </ol>
                <p className="rounded-md bg-muted p-3 text-sm">
                    {type === "whatsapp"
                        ? overview?.whatsappSignupAvailable ? "Live WhatsApp signup is being enabled for your workspace. Until then, use the demo channel or book a setup call." : "Live WhatsApp connection isn't available on this workspace yet. Use the demo channel to try everything now, or book a setup call and we'll connect your number with you."
                        : "Live SMS sending isn't available yet while we finalise our SMS provider. Use the demo SMS channel to try everything now."}
                </p>
                <PermissionGate permission="channels.manage" fallback={<p className="text-sm text-muted-foreground">Ask an owner or admin to connect channels.</p>}>
                    <div className="flex flex-wrap gap-2">
                        {!connected && <Button variant="bevel" onClick={() => run(() => connectDemo({ businessId }))}>Continue with demo channel</Button>}
                        <LinkButton variant="outline" href="/contact">Book a setup call</LinkButton>
                        {type === "sms" && can("billing.view") && <LinkButton variant="ghost" href="/dashboard/billing?credits=1">Add SMS credits</LinkButton>}
                    </div>
                </PermissionGate>
            </Panel>
            {connected && (
                <PermissionGate permission="channels.manage">
                    <Panel title="Send a test message" description={type === "whatsapp" ? "WhatsApp starts conversations with an approved template, so the test uses your first approved one." : "We'll send a short test SMS."}>
                        <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); void test() }}>
                            <FormField id="test-phone" label="Your phone number" className="min-w-64 flex-1">
                                <Input id="test-phone" type="tel" autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)} placeholder="024 123 4567" required />
                            </FormField>
                            <Button type="submit" disabled={sending || !phone.trim()}>{sending ? "Sending…" : "Send test"}</Button>
                        </form>
                    </Panel>
                </PermissionGate>
            )}
            <ConfirmDialog open={!!confirming} onOpenChange={open => { if (!open) setConfirming(null) }} title={`Disconnect ${label}?`} destructive
                consequence={`Messages on this channel stop immediately, including running campaigns and automations. You can reconnect later.`}
                confirmLabel="Disconnect" onConfirm={async () => { if (confirming) await run(() => disconnect({ businessId, channelId: confirming })) }} />
        </PageBody>
    )
}
