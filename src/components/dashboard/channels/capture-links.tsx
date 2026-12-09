"use client"

import { Checkbox } from "@/components/ui/checkbox"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState, type ComponentType } from "react"
import { IconAd, IconBrandGoogle, IconBrandInstagram, IconCode, IconLink, IconPlus, IconQrcode } from "@tabler/icons-react"
import { useMutation } from "convex/react"
import type { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { BackLink, DataTable, EmptyState, PageBody, PageHeader, PermissionGate, Pill, RelativeTime, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { StackedInput, StackedTextarea } from "@/components/ui/stacked-input"
import { FormField, selectClass } from "@/components/dashboard/messaging/form"
import { CAPTURE_KIND_LABELS, CAPTURE_PRESETS, type CaptureKind } from "./capture-labels"
import { cn } from "@/lib/utils"

const KINDS: CaptureKind[] = ["qr", "whatsapp_link", "website_widget", "instagram", "google_business"]

const KIND_STYLE: Record<CaptureKind, { icon: ComponentType<{ className?: string }>; tint: string }> = {
    qr: { icon: IconQrcode, tint: "bg-orange-500" },
    whatsapp_link: { icon: IconLink, tint: "bg-green-600" },
    website_widget: { icon: IconCode, tint: "bg-indigo-500" },
    instagram: { icon: IconBrandInstagram, tint: "bg-pink-500" },
    google_business: { icon: IconBrandGoogle, tint: "bg-sky-600" },
    ad: { icon: IconAd, tint: "bg-violet-500" },
}

/** A coloured icon chip for a QR code or link type. */
export function CaptureKindIcon({ kind, className }: { kind: CaptureKind; className?: string }) {
    const style = KIND_STYLE[kind] ?? KIND_STYLE.qr
    const Icon = style.icon
    return (
        <span aria-hidden className={cn("grid size-6 shrink-0 place-items-center rounded-md text-white", style.tint, className)}>
            <Icon className="size-3.5" />
        </span>
    )
}

/** Spec §7.9 QR codes and links: list, plus the "Generate QR code" dialog (opened by ?new=1&kind=…). */
export function CaptureLinks() {
    const search = useSearchParams()
    const [open, setOpen] = useState(search.get("new") === "1")
    const initialKind = (KINDS as string[]).includes(search.get("kind") ?? "") ? search.get("kind") as CaptureKind : "qr"
    const { results, status, loadMore } = useWorkspacePaginatedQuery(api.capture.queries.list, {}, 25)
    const rows = results ?? []
    return (
        <PageBody>
            <PageHeader title="QR codes and links" breadcrumb={<BackLink href="/dashboard/channels">Channels</BackLink>}
                description="Each code opens a chat with a ready-to-send message, so new leads arrive tagged and attributed."
                actions={<PermissionGate permission="channels.manage"><Button onClick={() => setOpen(true)}><IconPlus aria-hidden />Generate QR code</Button></PermissionGate>} />
            <DataTable
                rows={rows} getRowId={row => row._id} loading={status === "LoadingFirstPage"}
                loadMore={status === "CanLoadMore" ? () => loadMore(25) : undefined} loadingMore={status === "LoadingMore"}
                empty={<EmptyState icon={<IconQrcode aria-hidden />} title="No QR codes or links yet" body="Create a code for your counter, menu or flyers. Customers scan it and a chat opens with your message ready to send."
                    actions={<PermissionGate permission="channels.manage"><Button onClick={() => setOpen(true)}><IconPlus aria-hidden />Generate QR code</Button></PermissionGate>} />}
                columns={[
                    { id: "name", header: "Name", accessorFn: row => row.name, cell: ({ row }) => <span className="flex items-center gap-2.5"><CaptureKindIcon kind={row.original.kind} /><Link className="font-medium underline-offset-4 hover:underline" href={`/dashboard/channels/qr/${row.original._id}`}>{row.original.name}</Link></span> },
                    { id: "kind", header: "Type", accessorFn: row => CAPTURE_KIND_LABELS[row.kind], cell: ({ row }) => <span className="text-muted-foreground">{CAPTURE_KIND_LABELS[row.original.kind]}</span> },
                    { id: "channel", header: "Opens", accessorFn: row => `${row.destination === "sms" ? "SMS" : "WhatsApp"}${row.demo ? " (demo)" : ""}`, cell: ({ row }) => <span className="inline-flex items-center gap-1.5">{row.original.destination === "sms" ? "SMS" : "WhatsApp"}{row.original.demo && <Pill>Demo</Pill>}</span> },
                    { id: "scans", header: "Scans", accessorFn: row => row.stats.scans },
                    { id: "leads", header: "Leads", accessorFn: row => row.stats.leads },
                    { id: "created", header: "Created", accessorFn: row => row.createdAt, cell: ({ row }) => <span className="text-muted-foreground"><RelativeTime at={row.original.createdAt} /></span> },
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
                    <div className="grid gap-1.5">
                        <StackedInput id="link-name" label="Name" value={name} onChange={event => setName(event.target.value)} maxLength={80} required aria-describedby="link-name-hint" />
                        <p id="link-name-hint" className="px-1 text-xs text-muted-foreground">Only your team sees this, e.g. “Front counter”.</p>
                    </div>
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
                    <div className="grid gap-1.5">
                        <StackedTextarea id="link-message" label="Opening message" value={openingMessage} onChange={event => setOpeningMessage(event.target.value)} maxLength={300} rows={3} required aria-describedby="link-message-hint" />
                        <p id="link-message-hint" className="px-1 text-xs text-muted-foreground">{openingMessage.length}/300. A short reference code is added automatically.</p>
                    </div>
                    {options && options.tags.length > 0 && (
                        <fieldset className="grid gap-2">
                            <legend className="mb-2 text-sm text-muted-foreground">Tag new leads</legend>
                            <div className="flex flex-wrap gap-2">
                                {options.tags.map(tag => (
                                    <label key={tag._id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-edge bg-card py-1.5 pr-3 pl-2 text-sm has-[[data-checked]]:border-primary/40 has-[[data-checked]]:bg-primary/5">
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
