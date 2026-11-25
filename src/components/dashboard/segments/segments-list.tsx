"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { useMutation } from "convex/react"
import type { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { ConfirmDialog, EmptyState, PageBody, PageHeader, PermissionGate, RelativeTime, StatusBadge, useRunAction, useWorkspace, useWorkspacePaginatedQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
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
                actions={<PermissionGate permission="campaigns.manage"><LinkButton variant="bevel" href="/dashboard/segments/new">Create segment</LinkButton></PermissionGate>} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)} />Show archived</label>
            {status === "LoadingFirstPage" ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-36" />)}</div>
                : results.length === 0 ? (
                    <EmptyState title="No segments yet" body="Segments group contacts by what they do, like “inactive for 60 days” or “birthday this month”."
                        actions={<PermissionGate permission="campaigns.manage"><LinkButton variant="bevel" href="/dashboard/segments/new">Create segment</LinkButton></PermissionGate>} />
                ) : (
                    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {results.map(segment => (
                            <li key={segment._id} className="flex flex-col gap-2 rounded-xl border bg-card p-4">
                                <div className="flex items-start justify-between gap-2">
                                    <Link className="font-medium underline-offset-4 hover:underline" href={`/dashboard/segments/${segment._id}`}>{segment.name}</Link>
                                    <span className="flex gap-1"><StatusBadge status={segment.type} />{segment.archivedAt && <StatusBadge status="archived" />}</span>
                                </div>
                                {segment.description && <p className="text-sm text-muted-foreground">{segment.description}</p>}
                                <p className="text-2xl font-semibold tabular-nums">
                                    {segment.countStatus === "fresh" ? segment.contactCount.toLocaleString() : <span className="text-base font-normal text-muted-foreground">Updating…</span>}
                                    {segment.countStatus === "fresh" && <span className="ml-1 text-sm font-normal text-muted-foreground">contacts</span>}
                                </p>
                                <p className="text-xs text-muted-foreground">{segment.lastUsedAt ? <>Last used <RelativeTime at={segment.lastUsedAt} /></> : "Not used yet"}{segment.systemKey ? " · Culio segment" : ""}</p>
                                {!segment.archivedAt && (
                                    <div className="mt-auto flex flex-wrap gap-2 pt-2">
                                        {can("campaigns.manage") && <LinkButton size="sm" variant="outline" href={`/dashboard/campaigns/new?segmentId=${segment._id}`}>Use in campaign</LinkButton>}
                                        <LinkButton size="sm" variant="ghost" href={`/dashboard/segments/${segment._id}`}>{can("campaigns.manage") ? "Edit" : "View"}</LinkButton>
                                        {can("campaigns.manage") && <>
                                            <Button size="sm" variant="ghost" onClick={async () => { const id = await run(() => duplicate({ businessId, segmentId: segment._id })); if (id) router.push(`/dashboard/segments/${id}`) }}>Duplicate</Button>
                                            <Button size="sm" variant="ghost" onClick={() => setArchiving(segment._id)}>Archive</Button>
                                        </>}
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            {status === "CanLoadMore" && <Button variant="outline" onClick={() => loadMore(24)}>Load more</Button>}
            <ConfirmDialog open={!!archiving} onOpenChange={open => { if (!open) setArchiving(null) }} title="Archive this segment?" destructive confirmLabel="Archive"
                consequence="It can't be chosen for new campaigns. Campaigns that used it keep their history."
                onConfirm={async () => { if (archiving) await run(() => archive({ businessId, segmentId: archiving })) }} />
        </PageBody>
    )
}
