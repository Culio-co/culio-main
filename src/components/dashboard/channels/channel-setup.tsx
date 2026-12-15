"use client"

import { useState } from "react"
import { IconBrandWhatsapp, IconInfoCircle, IconMessage } from "@tabler/icons-react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import type { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { BackLink, ConfirmDialog, LineSkeleton, PageBody, PageHeader, PermissionGate, Pill, RelativeTime, RowsSkeleton, StatusBadge, useRunAction, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { FormField, LinkButton, Panel } from "@/components/dashboard/messaging/form"
import { cn } from "@/lib/utils"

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
    const ChannelIconGlyph = type === "whatsapp" ? IconBrandWhatsapp : IconMessage

    async function test() {
        setSending(true)
        const result = await run(() => sendTest({ businessId, channelType: type, phone }))
        setSending(false)
        if (result) toast.success(result.demo ? "Test sent on the demo channel. It shows as delivered in a few seconds." : "Test message sent.")
    }

    return (
        <PageBody>
            <PageHeader title={type === "whatsapp" ? "WhatsApp Business" : "SMS"} breadcrumb={<BackLink href="/dashboard/channels">Channels</BackLink>}
                description={type === "whatsapp" ? "Message customers on WhatsApp with your business name and number." : "Send texts to any phone, with or without WhatsApp."} />
            <Panel title={`Your ${label} channels`}>
                {!channels ? (
                    <ul className="-my-3 divide-y divide-edge">
                        <RowsSkeleton label={`Loading ${label} channels…`} as="li" rows={1} className="flex flex-wrap items-center justify-between gap-3 py-3">
                            <div aria-hidden className="flex min-w-0 items-start gap-3">
                                <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg text-white", type === "whatsapp" ? "bg-green-600" : "bg-sky-500")}><ChannelIconGlyph className="size-4.5" /></span>
                                <div className="min-w-0">
                                    <LineSkeleton className="text-sm font-medium" bar="w-52" />
                                    <span className="mt-1 flex items-center gap-2"><Skeleton className="h-5.5 w-20 rounded-md" /><LineSkeleton className="text-xs" bar="w-28" /></span>
                                </div>
                            </div>
                        </RowsSkeleton>
                    </ul>
                ) : mine.length === 0 ? <p className="text-sm text-muted-foreground">No {label} channel yet.</p> : (
                    <ul className="-my-3 divide-y divide-edge">
                        {mine.map(channel => (
                            <li key={channel._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                                <div className="flex min-w-0 items-start gap-3">
                                    <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-lg text-white", type === "whatsapp" ? "bg-green-600" : "bg-sky-500")}><ChannelIconGlyph className="size-4.5" /></span>
                                    <div className="min-w-0">
                                        <p className="text-sm font-medium">{channel.displayName}{channel.phoneNumber ? ` · ${channel.phoneNumber}` : ""}</p>
                                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                                            {channel.demo && <StatusBadge status="demo" />}<StatusBadge status={channel.status} />
                                            {channel.isDefault && <Pill tone="orange">Default</Pill>}
                                            {channel.lastActivityAt && <span>Last activity <RelativeTime at={channel.lastActivityAt} /></span>}
                                            {channel.qualityRating && <span>Quality {channel.qualityRating}</span>}
                                        </p>
                                    </div>
                                </div>
                                <PermissionGate permission="channels.manage">
                                    <div className="flex gap-2">
                                        {!channel.isDefault && channel.status === "connected" && (
                                            <Button size="sm" variant="outline" onClick={() => run(() => setDefault({ businessId, channelId: channel._id }))}>Make default</Button>
                                        )}
                                        {channel.status === "connected" ? (
                                            <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirming(channel._id)}>Disconnect</Button>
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
                <ol className="grid text-sm">
                    {STEPS[type].map((step, index) => (
                        <li key={step} className="group/step relative flex items-start gap-3 pb-3 last:pb-0">
                            <span aria-hidden className="absolute top-6 bottom-0 left-3 w-px bg-border group-last/step:hidden" />
                            <span className="relative grid size-6 shrink-0 place-items-center rounded-full border-2 border-primary/50 bg-card text-xs font-medium text-primary tabular-nums">{index + 1}</span>
                            <span className="pt-0.5">{step}</span>
                        </li>
                    ))}
                </ol>
                <p className="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-primary/5 px-3.5 py-2.5 text-sm">
                    <IconInfoCircle aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                    {type === "whatsapp"
                        ? overview?.whatsappSignupAvailable ? "Live WhatsApp signup is being enabled for your workspace. Until then, use the demo channel or book a setup call." : "Live WhatsApp connection isn't available on this workspace yet. Use the demo channel to try everything now, or book a setup call and we'll connect your number with you."
                        : "Live SMS sending isn't available yet while we finalise our SMS provider. Use the demo SMS channel to try everything now."}
                </p>
                <PermissionGate permission="channels.manage" fallback={<p className="text-sm text-muted-foreground">Ask an owner or admin to connect channels.</p>}>
                    <div className="flex flex-wrap gap-2">
                        {!connected && <Button size="md" onClick={() => run(() => connectDemo({ businessId }))}>Continue with demo channel</Button>}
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
                            <Button size="md" type="submit" loading={sending} loadingText="Sending…" disabled={!phone.trim()}>Send test</Button>
                        </form>
                    </Panel>
                </PermissionGate>
            )}
            <ConfirmDialog open={!!confirming} onOpenChange={open => { if (!open) setConfirming(null) }} title={`Disconnect ${label}?`} destructive
                consequence={`Messages on this channel stop immediately, including running campaigns and automations. You can reconnect later.`}
                confirmLabel="Disconnect" pendingLabel="Disconnecting…" onConfirm={async () => { if (confirming) await run(() => disconnect({ businessId, channelId: confirming })) }} />
        </PageBody>
    )
}
