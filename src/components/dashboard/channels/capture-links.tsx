"use client"

import { Checkbox } from "@/components/ui/checkbox"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { useMutation } from "convex/react"
import type { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { DataTable, EmptyState, PageBody, PageHeader, PermissionGate, RelativeTime, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { FormField, selectClass } from "@/components/dashboard/messaging/form"
import { CAPTURE_KIND_LABELS, CAPTURE_PRESETS, type CaptureKind } from "./capture-labels"

const KINDS: CaptureKind[] = ["qr", "whatsapp_link", "website_widget", "instagram", "google_business"]

/** Spec §7.9 QR codes and links: list, plus the "Generate QR code" dialog (opened by ?new=1&kind=…). */
export function CaptureLinks() {
    const search = useSearchParams()
    const [open, setOpen] = useState(search.get("new") === "1")
    const initialKind = (KINDS as string[]).includes(search.get("kind") ?? "") ? search.get("kind") as CaptureKind : "qr"
    const { results, status, loadMore } = useWorkspacePaginatedQuery(api.capture.queries.list, {}, 25)
    const rows = results ?? []
    return (
        <PageBody>
            <PageHeader title="QR codes and links" breadcrumb={<Link className="text-sm text-muted-foreground hover:underline" href="/dashboard/channels">Channels</Link>}
                description="Each code opens a chat with a ready-to-send message, so new leads arrive tagged and attributed."
                actions={<PermissionGate permission="channels.manage"><Button onClick={() => setOpen(true)}>Generate QR code</Button></PermissionGate>} />
            <DataTable
                rows={rows} getRowId={row => row._id} loading={status === "LoadingFirstPage"}
                loadMore={status === "CanLoadMore" ? () => loadMore(25) : undefined} loadingMore={status === "LoadingMore"}
                empty={<EmptyState title="No QR codes or links yet" body="Create a code for your counter, menu or flyers. Customers scan it and a chat opens with your message ready to send."
                    actions={<PermissionGate permission="channels.manage"><Button onClick={() => setOpen(true)}>Generate QR code</Button></PermissionGate>} />}
                columns={[
                    { id: "name", header: "Name", accessorFn: row => row.name, cell: ({ row }) => <Link className="font-medium underline-offset-4 hover:underline" href={`/dashboard/channels/qr/${row.original._id}`}>{row.original.name}</Link> },
                    { id: "kind", header: "Type", accessorFn: row => CAPTURE_KIND_LABELS[row.kind] },
                    { id: "channel", header: "Opens", accessorFn: row => `${row.destination === "sms" ? "SMS" : "WhatsApp"}${row.demo ? " (demo)" : ""}` },
                    { id: "scans", header: "Scans", accessorFn: row => row.stats.scans },
                    { id: "leads", header: "Leads", accessorFn: row => row.stats.leads },
                    { id: "created", header: "Created", accessorFn: row => row.createdAt, cell: ({ row }) => <RelativeTime at={row.original.createdAt} /> },
                ]}
            />
            <CreateLinkDialog open={open} onOpenChange={setOpen} initialKind={initialKind} />
        </PageBody>
    )
}

function CreateLinkDialog({ open, onOpenChange, initialKind }: { open: boolean; onOpenChange: (open: boolean) => void; initialKind: CaptureKind }) {
    const router = useRouter()
    const run = useRunAction()
    const { businessId } = useWorkspace()
    const channels = useWorkspaceQuery(api.channels.queries.list, open ? {} : "skip")
    const options = useWorkspaceQuery(api.segments.queries.ruleOptions, open ? {} : "skip")
    const create = useMutation(api.capture.mutations.create)
    const connected = channels?.filter(channel => channel.status === "connected") ?? []
    const [kind, setKind] = useState<CaptureKind>(initialKind)
    const [name, setName] = useState("")
    const [channelId, setChannelId] = useState("")
    const [openingMessage, setOpeningMessage] = useState<string>(CAPTURE_PRESETS[0].openingMessage)
    const [tagIds, setTagIds] = useState<string[]>([])
    const [assignee, setAssignee] = useState("")
    const [branchId, setBranchId] = useState("")
    const [saving, setSaving] = useState(false)
    const chosenChannel = channelId || connected.find(channel => channel.type === "whatsapp" && channel.isDefault)?._id || connected[0]?._id || ""

    async function submit() {
        setSaving(true)
        const result = await run(() => create({
            businessId, kind, name, openingMessage, channelId: chosenChannel as Id<"channels">,
            tagIds: tagIds as Id<"tags">[], assigneeUserId: assignee || null, branchId: (branchId || null) as Id<"branches"> | null,
        }))
        setSaving(false)
        if (result) {
            onOpenChange(false)
            router.push(`/dashboard/channels/qr/${result.linkId}`)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
                render={<form onSubmit={event => { event.preventDefault(); void submit() }} />}
                footer={
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                        <Button type="submit" loading={saving} disabled={!chosenChannel || !name.trim() || !openingMessage.trim()}>Create</Button>
                    </DialogFooter>
                }
            >
                <DialogTitle>Generate a QR code or link</DialogTitle>
                <DialogDescription>Customers who scan it get a chat with this message ready to send.</DialogDescription>
                <div className="grid gap-4">
                    <FormField id="link-kind" label="Type">
                        <select id="link-kind" className={selectClass} value={kind} onChange={event => setKind(event.target.value as CaptureKind)}>
                            {KINDS.map(value => <option key={value} value={value}>{CAPTURE_KIND_LABELS[value]}</option>)}
                        </select>
                    </FormField>
                    <FormField id="link-name" label="Name" hint="Only your team sees this, e.g. “Front counter”.">
                        <Input id="link-name" value={name} onChange={event => setName(event.target.value)} maxLength={80} required />
                    </FormField>
                    <FormField id="link-channel" label="Opens a chat on">
                        <select id="link-channel" className={selectClass} value={chosenChannel} onChange={event => setChannelId(event.target.value)} required>
                            {connected.length === 0 && <option value="">No connected channel</option>}
                            {connected.map(channel => <option key={channel._id} value={channel._id}>{channel.type === "sms" ? "SMS" : "WhatsApp"} · {channel.displayName}{channel.demo ? " (demo)" : ""}</option>)}
                        </select>
                    </FormField>
                    <FormField id="link-preset" label="Use case">
                        <select id="link-preset" className={selectClass} defaultValue="" onChange={event => {
                            const preset = CAPTURE_PRESETS.find(item => item.key === event.target.value)
                            if (preset) { setOpeningMessage(preset.openingMessage); if (!name) setName(preset.label) }
                        }}>
                            <option value="">Choose a preset (optional)</option>
                            {CAPTURE_PRESETS.map(preset => <option key={preset.key} value={preset.key}>{preset.label}</option>)}
                        </select>
                    </FormField>
                    <FormField id="link-message" label="Opening message" hint={`${openingMessage.length}/300. A short reference code is added automatically.`}>
                        <Textarea id="link-message" value={openingMessage} onChange={event => setOpeningMessage(event.target.value)} maxLength={300} rows={3} required />
                    </FormField>
                    {options && options.tags.length > 0 && (
                        <fieldset className="grid gap-2">
                            <legend className="text-sm font-medium">Tag new leads</legend>
                            <div className="flex flex-wrap gap-3">
                                {options.tags.map(tag => (
                                    <label key={tag._id} className="flex items-center gap-2 text-sm">
                                        <Checkbox checked={tagIds.includes(tag._id)} onCheckedChange={checked => setTagIds(checked ? [...tagIds, tag._id] : tagIds.filter(id => id !== tag._id))} />
                                        {tag.name}
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <FormField id="link-assignee" label="Assign leads to">
                            <select id="link-assignee" className={selectClass} value={assignee} onChange={event => setAssignee(event.target.value)}>
                                <option value="">Nobody (use auto-assign)</option>
                                {options?.members.map(member => <option key={member.userId} value={member.userId}>{member.name}</option>)}
                            </select>
                        </FormField>
                        <FormField id="link-branch" label="Branch">
                            <select id="link-branch" className={selectClass} value={branchId} onChange={event => setBranchId(event.target.value)}>
                                <option value="">Any branch</option>
                                {options?.branches.map(branch => <option key={branch._id} value={branch._id}>{branch.name}</option>)}
                            </select>
                        </FormField>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}
