"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { useMutation } from "convex/react"
import type { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { ConfirmDialog, DataTable, EmptyState, PageBody, PageHeader, PageTabs, PermissionGate, RelativeTime, StatusBadge, useRunAction, useWorkspace, useWorkspacePaginatedQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { LinkButton } from "@/components/dashboard/messaging/form"
import { STRATEGY_LABELS } from "./labels"

const TABS = [
    { key: "", label: "All" }, { key: "draft", label: "Drafts" }, { key: "scheduled", label: "Scheduled" },
    { key: "running", label: "Running" }, { key: "completed", label: "Completed" }, { key: "failed", label: "Failed" },
] as const

/** Spec §7.5 campaign list with tabs and funnel counts. */
export function CampaignsList() {
    const search = useSearchParams()
    const tab = TABS.find(item => item.key === search.get("tab"))?.key ?? ""
    return (
        <PageBody>
            <PageHeader title="Campaigns" description="Send WhatsApp and SMS campaigns and see who replied, booked or opted out."
                actions={<PermissionGate permission="campaigns.manage"><LinkButton variant="bevel" href="/dashboard/campaigns/new">New campaign</LinkButton></PermissionGate>} />
            <PageTabs active={tab ? `/dashboard/campaigns?tab=${tab}` : "/dashboard/campaigns"}
                tabs={TABS.map(item => ({ label: item.label, href: item.key ? `/dashboard/campaigns?tab=${item.key}` : "/dashboard/campaigns" }))} />
            {tab === "draft" && <CampaignTable status="pending_approval" heading="Waiting for approval" hideWhenEmpty />}
            <CampaignTable key={tab} status={tab || undefined} />
        </PageBody>
    )
}

type Status = "draft" | "pending_approval" | "scheduled" | "running" | "completed" | "failed" | "cancelled"

function CampaignTable({ status, heading, hideWhenEmpty }: { status?: Status | ""; heading?: string; hideWhenEmpty?: boolean }) {
    const router = useRouter()
    const run = useRunAction()
    const { businessId, can } = useWorkspace()
    const { results, status: loading, loadMore } = useWorkspacePaginatedQuery(api.campaigns.queries.list, { status: (status || undefined) as Status | undefined }, 25)
    const duplicate = useMutation(api.campaigns.mutations.duplicate)
    const cancel = useMutation(api.campaigns.mutations.cancel)
    const remove = useMutation(api.campaigns.mutations.remove)
    const [pending, setPending] = useState<{ kind: "cancel" | "remove"; id: Id<"campaigns">; name: string } | null>(null)
    if (hideWhenEmpty && results.length === 0) return null
    return (
        <section className="grid gap-2">
            {heading && <h2 className="font-semibold">{heading}</h2>}
            <DataTable rows={results} getRowId={row => row._id} loading={loading === "LoadingFirstPage"}
                loadMore={loading === "CanLoadMore" ? () => loadMore(25) : undefined} loadingMore={loading === "LoadingMore"}
                empty={<EmptyState title="Create your first campaign from a proven template." body="Pick a goal, choose who should get it, and Culio handles consent, opt-outs and delivery."
                    actions={<PermissionGate permission="campaigns.manage"><LinkButton variant="bevel" href="/dashboard/campaigns/new">New campaign</LinkButton></PermissionGate>} />}
                columns={[
                    { id: "name", header: "Campaign", accessorFn: row => row.name, cell: ({ row }) => (
                        <Link className="font-medium underline-offset-4 hover:underline" href={row.original.status === "draft" ? `/dashboard/campaigns/${row.original._id}/edit` : `/dashboard/campaigns/${row.original._id}`}>{row.original.name}{row.original.createdBy === "system" && row.original.description === "Sample campaign" && <span className="ml-2 text-xs text-muted-foreground">(Sample)</span>}</Link>
                    ) },
                    { id: "channel", header: "Channel", accessorFn: row => STRATEGY_LABELS[row.channelStrategy] },
                    { id: "audience", header: "Audience", accessorFn: row => row.audience.contactCount ?? 0 },
                    { id: "status", header: "Status", accessorFn: row => row.status, cell: ({ row }) => <StatusBadge status={row.original.status} /> },
                    { id: "sent", header: "Sent", accessorFn: row => row.stats.sent },
                    { id: "delivered", header: "Delivered", accessorFn: row => row.stats.delivered },
                    { id: "replies", header: "Replies", accessorFn: row => row.stats.replies },
                    { id: "conversions", header: "Conversions", accessorFn: row => row.stats.conversions },
                    { id: "optouts", header: "Opt-outs", accessorFn: row => row.stats.optOuts },
                    { id: "date", header: "Date", accessorFn: row => row.launchedAt ?? row.createdAt, cell: ({ row }) => <RelativeTime at={row.original.launchedAt ?? row.original.createdAt} /> },
                    { id: "actions", header: "Actions", enableSorting: false, cell: ({ row }) => {
                        const campaign = row.original
                        return (
                            <div className="flex gap-1">
                                {can("campaigns.manage") && <Button size="xs" variant="ghost" onClick={async () => { const id = await run(() => duplicate({ businessId, campaignId: campaign._id })); if (id) router.push(`/dashboard/campaigns/${id}/edit`) }}>Duplicate</Button>}
                                {can("campaigns.send") && (campaign.status === "scheduled" || campaign.status === "running") && <Button size="xs" variant="ghost" onClick={() => setPending({ kind: "cancel", id: campaign._id, name: campaign.name })}>Cancel</Button>}
                                {can("campaigns.manage") && campaign.status === "draft" && <Button size="xs" variant="ghost" onClick={() => setPending({ kind: "remove", id: campaign._id, name: campaign.name })}>Delete</Button>}
                            </div>
                        )
                    } },
                ]} />
            <ConfirmDialog open={!!pending} onOpenChange={open => { if (!open) setPending(null) }} destructive
                title={pending?.kind === "cancel" ? `Cancel "${pending?.name}"?` : `Delete "${pending?.name}"?`}
                consequence={pending?.kind === "cancel" ? "Messages not sent yet will be stopped. Messages already sent are unaffected." : "This draft will be deleted."}
                confirmLabel={pending?.kind === "cancel" ? "Cancel campaign" : "Delete draft"}
                onConfirm={async () => { if (pending) await run(() => pending.kind === "cancel" ? cancel({ businessId, campaignId: pending.id }) : remove({ businessId, campaignId: pending.id })) }} />
        </section>
    )
}
