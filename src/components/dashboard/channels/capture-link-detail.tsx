"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useMutation } from "convex/react"
import QRCode from "qrcode"
import { toast } from "sonner"
import type { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { ConfirmDialog, PageBody, PageHeader, PermissionGate, StatCard, useRunAction, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { PhonePreview } from "@/components/dashboard/messaging"
import { FormField, Panel } from "@/components/dashboard/messaging/form"
import { CAPTURE_KIND_LABELS } from "./capture-labels"

function download(href: string, fileName: string) {
    const anchor = document.createElement("a")
    anchor.href = href
    anchor.download = fileName
    anchor.click()
}

/** Spec §7.9 link detail: QR (PNG/SVG), link and embed snippet, scan preview, stats, demo simulation, edit and archive. */
export function CaptureLinkDetail({ linkId }: { linkId: Id<"captureLinks"> }) {
    const router = useRouter()
    const run = useRunAction()
    const { businessId } = useWorkspace()
    const link = useWorkspaceQuery(api.capture.queries.get, { linkId })
    const update = useMutation(api.capture.mutations.update)
    const archive = useMutation(api.capture.mutations.archive)
    const simulate = useMutation(api.channels.mutations.simulateInbound)
    const [png, setPng] = useState("")
    const [editing, setEditing] = useState(false)
    const [name, setName] = useState("")
    const [message, setMessage] = useState("")
    const [phone, setPhone] = useState("")
    const [archiving, setArchiving] = useState(false)
    // Rendered client-side only (the query is undefined during server rendering).
    const origin = typeof window === "undefined" ? "" : window.location.origin
    const url = link ? link.url ?? `${origin}/l/${link.code}` : ""

    useEffect(() => {
        if (!url) return
        let cancelled = false
        QRCode.toDataURL(url, { margin: 1, width: 640, errorCorrectionLevel: "M" }).then(data => { if (!cancelled) setPng(data) }).catch(() => setPng(""))
        return () => { cancelled = true }
    }, [url])

    if (link === undefined) return <PageBody><Skeleton className="h-96" /></PageBody>
    const fileName = link.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "qr-code"
    const snippet = `<script src="${origin}/widget.js?code=${link.code}" async></script>`

    async function saveEdit() {
        const ok = await run(() => update({ businessId, linkId, name, openingMessage: message }))
        if (ok !== undefined) setEditing(false)
    }

    return (
        <PageBody>
            <PageHeader title={link.name} breadcrumb={<Link className="text-sm text-muted-foreground hover:underline" href="/dashboard/channels/qr">QR codes and links</Link>}
                description={`${CAPTURE_KIND_LABELS[link.kind]} · opens ${link.destination === "sms" ? "SMS" : "WhatsApp"}${link.demo ? " on the demo channel" : ""}${link.archivedAt ? " · archived" : ""}`}
                actions={!link.archivedAt && <PermissionGate permission="channels.manage"><div className="flex gap-2">
                    <Button variant="outline" onClick={() => { setName(link.name); setMessage(link.openingMessage); setEditing(true) }}>Edit</Button>
                    <Button variant="ghost" onClick={() => setArchiving(true)}>Archive</Button>
                </div></PermissionGate>} />
            <div className="grid gap-4 sm:grid-cols-3">
                <StatCard label="Scans" value={link.stats.scans} />
                <StatCard label="Messages" value={link.stats.messages} />
                <StatCard label="New leads" value={link.stats.leads} />
            </div>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <div className="grid content-start gap-6">
                    <Panel title="Share">
                        <div className="flex flex-wrap items-start gap-6">
                            {/* eslint-disable-next-line @next/next/no-img-element -- generated data: URL, nothing to optimise */}
                            {png ? <img src={png} alt={`QR code for ${link.name}`} width={200} height={200} className="rounded-md border bg-white p-2" /> : <Skeleton className="size-[200px]" />}
                            <div className="grid min-w-64 flex-1 gap-3">
                                <FormField id="link-url" label="Link"><Input id="link-url" readOnly value={url} onFocus={event => event.target.select()} /></FormField>
                                <div className="flex flex-wrap gap-2">
                                    <Button variant="outline" onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("Link copied"))}>Copy link</Button>
                                    <Button variant="outline" disabled={!png} onClick={() => download(png, `${fileName}.png`)}>Download PNG</Button>
                                    <Button variant="outline" onClick={async () => {
                                        const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" })
                                        download(URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })), `${fileName}.svg`)
                                    }}>Download SVG</Button>
                                </div>
                                {link.kind === "website_widget" && (
                                    <FormField id="link-snippet" label="Website snippet" hint="Paste this before </body> on your website to show a chat button.">
                                        <Textarea id="link-snippet" readOnly rows={2} value={snippet} onFocus={event => event.target.select()} className="font-mono text-xs" />
                                    </FormField>
                                )}
                            </div>
                        </div>
                    </Panel>
                    {editing && (
                        <Panel title="Edit link" description="The code and reference never change, so printed QR codes keep working.">
                            <form className="grid gap-4" onSubmit={event => { event.preventDefault(); void saveEdit() }}>
                                <FormField id="edit-name" label="Name"><Input id="edit-name" value={name} onChange={event => setName(event.target.value)} maxLength={80} required /></FormField>
                                <FormField id="edit-message" label="Opening message"><Textarea id="edit-message" value={message} onChange={event => setMessage(event.target.value)} maxLength={300} rows={3} required /></FormField>
                                <div className="flex gap-2"><Button type="submit" variant="bevel">Save</Button><Button type="button" variant="outline" onClick={() => setEditing(false)}>Cancel</Button></div>
                            </form>
                        </Panel>
                    )}
                    {link.demo && !link.archivedAt && (
                        <PermissionGate permission="inbox.manage">
                            <Panel title="Try it on the demo channel" description="Simulate a customer scanning the code and sending the message. The lead appears in your Inbox, tagged and attributed to this code.">
                                <form className="flex flex-wrap items-end gap-3" onSubmit={async event => {
                                    event.preventDefault()
                                    const result = await run(() => simulate({ businessId, phone, body: link.openingMessage, channelType: link.destination, refToken: link.refToken }))
                                    if (result) toast.success("Simulated message received", { action: { label: "Open Inbox", onClick: () => router.push(`/dashboard/inbox/${result.conversationId}`) } })
                                }}>
                                    <FormField id="sim-phone" label="Customer phone" className="min-w-64 flex-1"><Input id="sim-phone" type="tel" value={phone} onChange={event => setPhone(event.target.value)} placeholder="024 123 4567" required /></FormField>
                                    <Button type="submit">Simulate scan and message</Button>
                                </form>
                            </Panel>
                        </PermissionGate>
                    )}
                </div>
                <Panel title="What customers see">
                    <PhonePreview channel={link.destination} body={link.prefilledText} senderName="You → business" />
                    <p className="text-xs text-muted-foreground">The reference at the end lets Culio attribute the lead to this code; it&apos;s hidden in your Inbox.</p>
                </Panel>
            </div>
            <ConfirmDialog open={archiving} onOpenChange={setArchiving} title="Archive this code?" destructive confirmLabel="Archive"
                consequence="Scanning it will show “not found”, and new messages won't be attributed to it. Existing leads keep their history."
                onConfirm={async () => { await run(() => archive({ businessId, linkId })); router.push("/dashboard/channels/qr") }} />
        </PageBody>
    )
}
