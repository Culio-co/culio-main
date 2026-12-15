"use client"

import { Checkbox } from "@/components/ui/checkbox"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { useMutation } from "convex/react"
import type { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { ConfirmDialog, DataTable, EmptyState, PageBody, PageHeader, PermissionGate, Pill, RelativeTime, StatusBadge, useRunAction, useWorkspace, useWorkspacePaginatedQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { IconFilter, IconPlus } from "@tabler/icons-react"
import { LinkButton } from "@/components/dashboard/messaging/form"

/** Spec §7.4 segment list. */
export function SegmentsList() {
    const router = useRouter()
    const run = useRunAction()
    const { businessId, can } = useWorkspace()
    const [showArchived, setShowArchived] = useState(false)
    const [archiving, setArchiving] = useState<Id<"segments"> | null>(null)
    const { results, status, loadMore } = useWorkspacePaginatedQuery(api.segments.queries.list, { includeArchived: showArchived }, 24)
    const duplicate = useMutation(api.segments.mutations.duplicate)
    const archive = useMutation(api.segments.mutations.archive)
    return (
        <PageBody>
            <PageHeader title="Segments" description="Groups of contacts that update themselves, ready for campaigns and automations."
                actions={<PermissionGate permission="campaigns.manage"><LinkButton href="/dashboard/segments/new"><IconPlus aria-hidden />New segment</LinkButton></PermissionGate>} />
            <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border border-edge bg-card px-2.5 text-sm shadow-xs hover:bg-muted/40 has-data-checked:border-primary/40 has-data-checked:bg-primary/5 dark:bg-input/30">
                    <Checkbox size="sm" checked={showArchived} onCheckedChange={setShowArchived} />Show archived
                </label>
            </div>
            <DataTable label="Segments" rows={results} getRowId={row => row._id} loading={status === "LoadingFirstPage"}
                loadMore={status === "CanLoadMore" ? () => loadMore(24) : undefined}
                empty={<EmptyState icon={<IconFilter aria-hidden />} title="No segments yet" body="Segments group contacts by what they do, like “inactive for 60 days” or “birthday this month”."
                    actions={<PermissionGate permission="campaigns.manage"><LinkButton href="/dashboard/segments/new"><IconPlus aria-hidden />Create segment</LinkButton></PermissionGate>} />}
                columns={[
                    {
                        id: "name", header: "Segment", accessorFn: row => row.name, meta: { skeleton: "lines" }, cell: ({ row: { original: segment } }) => (
                            <div className="grid min-w-48 gap-0.5">
                                <Link className="font-medium underline-offset-4 hover:underline" href={`/dashboard/segments/${segment._id}`}>{segment.name}</Link>
                                {segment.description && <p className="line-clamp-2 max-w-md text-xs text-muted-foreground">{segment.description}</p>}
                            </div>
                        ),
                    },
                    {
                        id: "type", header: "Type", accessorFn: row => row.type, meta: { skeleton: "pill" }, cell: ({ row: { original: segment } }) => (
                            <span className="flex flex-wrap gap-1"><StatusBadge status={segment.type} />{segment.archivedAt && <StatusBadge status="archived" />}{segment.systemKey && <Pill tone="orange">Culio segment</Pill>}</span>
                        ),
                    },
                    {
                        id: "contacts", header: "Contacts", accessorFn: row => row.countStatus === "fresh" ? row.contactCount : -1, cell: ({ row: { original: segment } }) => (
                            segment.countStatus === "fresh"
                                ? <span className="font-medium tabular-nums">{segment.contactCount.toLocaleString()}<span className="ml-1 font-normal text-muted-foreground">contacts</span></span>
                                : <span className="text-muted-foreground">Updating…</span>
                        ),
                    },
                    {
                        id: "lastUsed", header: "Last used", accessorFn: row => row.lastUsedAt ?? 0, cell: ({ row: { original: segment } }) => (
                            <span className="whitespace-nowrap text-muted-foreground">{segment.lastUsedAt ? <RelativeTime at={segment.lastUsedAt} /> : "Not used yet"}</span>
                        ),
                    },
                    {
                        id: "actions", header: "Actions", enableSorting: false, meta: { skeleton: "actions" }, cell: ({ row: { original: segment } }) => !segment.archivedAt && (
                            <div className="flex flex-wrap items-center justify-end gap-1">
                                {can("campaigns.manage") && <LinkButton size="sm" variant="outline" href={`/dashboard/campaigns/new?segmentId=${segment._id}`}>Use in campaign</LinkButton>}
                                <LinkButton size="sm" variant="ghost" href={`/dashboard/segments/${segment._id}`}>{can("campaigns.manage") ? "Edit" : "View"}</LinkButton>
                                {can("campaigns.manage") && <>
                                    <Button size="sm" variant="ghost" onClick={async () => { const id = await run(() => duplicate({ businessId, segmentId: segment._id })); if (id) router.push(`/dashboard/segments/${id}`) }}>Duplicate</Button>
                                    <Button size="sm" variant="ghost" onClick={() => setArchiving(segment._id)}>Archive</Button>
                                </>}
                            </div>
                        ),
                    },
                ]} />
            <ConfirmDialog open={!!archiving} onOpenChange={open => { if (!open) setArchiving(null) }} title="Archive this segment?" destructive confirmLabel="Archive" pendingLabel="Archiving…"
                consequence="It can't be chosen for new campaigns. Campaigns that used it keep their history."
                onConfirm={async () => { if (archiving) await run(() => archive({ businessId, segmentId: archiving })) }} />
        </PageBody>
    )
}
