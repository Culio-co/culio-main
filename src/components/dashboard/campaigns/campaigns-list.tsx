"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { useMutation } from "convex/react"
import type { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { IconPlus, IconSpeakerphone } from "@tabler/icons-react"
import { ConfirmDialog, DataTable, EmptyState, PageBody, PageHeader, PageTabs, PermissionGate, Pill, RelativeTime, StatusBadge, useRunAction, useWorkspace, useWorkspacePaginatedQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { LinkButton } from "@/components/dashboard/messaging/form"
import { GOAL_LABELS, GOALS, STRATEGY_LABELS } from "./labels"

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
                actions={<PermissionGate permission="campaigns.manage"><LinkButton href="/dashboard/campaigns/new"><IconPlus aria-hidden /> New campaign</LinkButton></PermissionGate>} />
            <PageTabs active={tab ? `/dashboard/campaigns?tab=${tab}` : "/dashboard/campaigns"}
                tabs={TABS.map(item => ({ label: item.label, href: item.key ? `/dashboard/campaigns?tab=${item.key}` : "/dashboard/campaigns" }))} />
            {tab === "draft" && <CampaignTable status="pending_approval" heading="Waiting for approval" hideWhenEmpty />}
            <CampaignTable key={tab} status={tab || undefined} />
        </PageBody>
    )
}

function Count({ value, positive }: { value: number; positive?: boolean }) {
    return <span className={positive && value > 0 ? "font-medium text-green-700 tabular-nums dark:text-green-400" : "tabular-nums"}>{value.toLocaleString()}</span>
}

/** Starter goals shown under the empty state; each opens the builder with that goal preselected. */
function GoalSuggestions() {
    return (
        <div className="grid gap-3 text-left">
            <p className="text-center text-sm text-muted-foreground">Popular ways to start</p>
            <ul className="grid gap-3 sm:grid-cols-3">
                {GOALS.slice(0, 3).map(goal => (
                    <li key={goal.value} className="flex flex-col gap-2 rounded-xl border border-edge bg-card p-3.5 shadow-xs">
                        <span className="text-sm font-medium">{goal.label}</span>
                        <span className="text-xs text-muted-foreground">{goal.description}</span>
                        <span className="mt-auto flex items-center justify-between gap-2 pt-1 text-xs">
                            <span className="text-muted-foreground">{goal.metric}</span>
                            <Link href={`/dashboard/campaigns/new?goal=${goal.value}`} aria-label={`Use the ${goal.label} goal`}
                                className="rounded-md font-medium text-primary hover:underline">Use →</Link>
                        </span>
                    </li>
                ))}
            </ul>
        </div>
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
        <section className="grid gap-3">
            {heading && <h2 className="text-base font-medium tracking-tight">{heading}</h2>}
            <DataTable rows={results} getRowId={row => row._id} loading={loading === "LoadingFirstPage"}
                loadMore={loading === "CanLoadMore" ? () => loadMore(25) : undefined} loadingMore={loading === "LoadingMore"}
                empty={<EmptyState icon={<IconSpeakerphone aria-hidden />} title="Create your first campaign from a proven template." body="Pick a goal, choose who should get it, and Culio handles consent, opt-outs and delivery."
                    actions={<PermissionGate permission="campaigns.manage"><LinkButton href="/dashboard/campaigns/new"><IconPlus aria-hidden /> New campaign</LinkButton></PermissionGate>}>
                    {!status && can("campaigns.manage") && <GoalSuggestions />}
                </EmptyState>}
                columns={[
                    { id: "name", header: "Campaign", accessorFn: row => row.name, meta: { skeleton: "lines" }, cell: ({ row }) => {
                        const campaign = row.original
                        const sample = campaign.createdBy === "system" && campaign.description === "Sample campaign"
                        return (
                            <div className="grid min-w-40 gap-0.5">
                                <span className="flex items-center gap-2">
                                    <Link className="font-medium text-foreground underline-offset-4 hover:underline" href={campaign.status === "draft" ? `/dashboard/campaigns/${campaign._id}/edit` : `/dashboard/campaigns/${campaign._id}`}>{campaign.name}</Link>
                                    {sample && <Pill>Sample</Pill>}
                                </span>
                                <span className="line-clamp-1 text-xs text-muted-foreground">{!sample && campaign.description ? campaign.description : GOAL_LABELS[campaign.goal]}</span>
                            </div>
                        )
                    } },
                    { id: "channel", header: "Channel", accessorFn: row => STRATEGY_LABELS[row.channelStrategy], cell: ({ row }) => <span className="whitespace-nowrap text-muted-foreground">{STRATEGY_LABELS[row.original.channelStrategy]}</span> },
                    { id: "audience", meta: { align: "right" }, header: "Audience", accessorFn: row => row.audience.contactCount ?? 0, cell: ({ cell }) => <Count value={cell.getValue() as number} /> },
                    { id: "status", header: "Status", accessorFn: row => row.status, meta: { skeleton: "pill" }, cell: ({ row }) => <StatusBadge status={row.original.status} /> },
                    { id: "sent", meta: { align: "right" }, header: "Sent", accessorFn: row => row.stats.sent, cell: ({ cell }) => <Count value={cell.getValue() as number} /> },
                    { id: "delivered", meta: { align: "right" }, header: "Delivered", accessorFn: row => row.stats.delivered, cell: ({ cell }) => <Count value={cell.getValue() as number} /> },
                    { id: "replies", meta: { align: "right" }, header: "Replies", accessorFn: row => row.stats.replies, cell: ({ row }) => <Count value={row.original.stats.replies} positive /> },
                    { id: "conversions", meta: { align: "right" }, header: "Conversions", accessorFn: row => row.stats.conversions, cell: ({ cell }) => <Count value={cell.getValue() as number} /> },
                    { id: "optouts", meta: { align: "right" }, header: "Opt-outs", accessorFn: row => row.stats.optOuts, cell: ({ cell }) => <Count value={cell.getValue() as number} /> },
                    { id: "date", header: "Date", accessorFn: row => row.launchedAt ?? row.createdAt, cell: ({ row }) => <span className="whitespace-nowrap text-muted-foreground"><RelativeTime at={row.original.launchedAt ?? row.original.createdAt} /></span> },
                    { id: "actions", header: "Actions", enableSorting: false, meta: { skeleton: "number" }, cell: ({ row }) => {
                        const campaign = row.original
                        return (
                            <div className="flex justify-end gap-1">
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
                pendingLabel={pending?.kind === "cancel" ? "Cancelling…" : "Deleting…"}
                onConfirm={async () => { if (pending) await run(() => pending.kind === "cancel" ? cancel({ businessId, campaignId: pending.id }) : remove({ businessId, campaignId: pending.id })) }} />
        </section>
    )
}
