"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import type { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { ConfirmDialog, DataTable, Money, PageBody, PageHeader, RelativeTime, StatCard, StatusBadge, SystemBanner, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { FAILURE_REASON_LABELS, PhonePreview, type FailureReason } from "@/components/dashboard/messaging"
import { FormField, LinkButton, Panel } from "@/components/dashboard/messaging/form"
import { GOAL_LABELS, STRATEGY_LABELS } from "./labels"

const percent = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—")

/** Spec §7.5 campaign detail: funnel, replies, failed deliveries, message, cost and timeline. */
export function CampaignDetail({ campaignId }: { campaignId: Id<"campaigns"> }) {
    const router = useRouter()
    const run = useRunAction()
    const { businessId, can } = useWorkspace()
    const data = useWorkspaceQuery(api.campaigns.queries.get, { campaignId })
    const timeline = useWorkspaceQuery(api.campaigns.queries.timeline, { campaignId })
    const duplicate = useMutation(api.campaigns.mutations.duplicate)
    const cancel = useMutation(api.campaigns.mutations.cancel)
    const approve = useMutation(api.campaigns.mutations.approve)
    const reject = useMutation(api.campaigns.mutations.reject)
    const [cancelling, setCancelling] = useState(false)
    const [rejectReason, setRejectReason] = useState("")
    if (!data) return <PageBody><Skeleton className="h-96" /></PageBody>
    const { campaign, stats, template, segment } = data
    const estimate = campaign.estimate
    const active = campaign.status === "running" || campaign.status === "scheduled"

    return (
        <PageBody>
            <PageHeader title={campaign.name} breadcrumb={<Link className="text-sm text-muted-foreground hover:underline" href="/dashboard/campaigns">Campaigns</Link>}
                description={`${GOAL_LABELS[campaign.goal]} · ${STRATEGY_LABELS[campaign.channelStrategy]} · ${segment ? segment.name : campaign.audience.type === "contacts" ? "Chosen contacts" : "No audience"}`}
                actions={<div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={campaign.status} />
                    {campaign.status === "draft" && can("campaigns.manage") && <LinkButton variant="bevel" href={`/dashboard/campaigns/${campaign._id}/edit`}>Continue editing</LinkButton>}
                    {can("campaigns.manage") && <Button variant="outline" onClick={async () => { const id = await run(() => duplicate({ businessId, campaignId })); if (id) router.push(`/dashboard/campaigns/${id}/edit`) }}>Duplicate</Button>}
                    {(active || campaign.status === "pending_approval") && can("campaigns.send") && <Button variant="ghost" onClick={() => setCancelling(true)}>Cancel</Button>}
                </div>} />
            {campaign.status === "scheduled" && campaign.scheduledAt && <SystemBanner>Scheduled for {new Date(campaign.scheduledAt).toLocaleString()}.</SystemBanner>}
            {campaign.status === "failed" && <SystemBanner severity="critical">This campaign could not be sent: {campaign.failureDetail}</SystemBanner>}
            {campaign.status === "pending_approval" && (
                <Panel title="Waiting for approval">
                    {can("campaigns.approve") ? (
                        <div className="flex flex-wrap items-end gap-3">
                            <Button variant="bevel" onClick={async () => { const done = await run(() => approve({ businessId, campaignId })); if (done !== undefined) toast.success("Approved") }}>Approve and send</Button>
                            <FormField id="reject-reason" label="Or request changes" className="min-w-64 flex-1"><Input id="reject-reason" value={rejectReason} onChange={event => setRejectReason(event.target.value)} placeholder="What should change?" /></FormField>
                            <Button variant="outline" disabled={!rejectReason.trim()} onClick={() => run(() => reject({ businessId, campaignId, reason: rejectReason }))}>Request changes</Button>
                        </div>
                    ) : <p className="text-sm text-muted-foreground">An owner or admin will review it.</p>}
                </Panel>
            )}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Sent" value={stats.sent.toLocaleString()} comparison={estimate ? `of ${estimate.audience.toLocaleString()} in the audience` : undefined} />
                <StatCard label="Delivered" value={stats.delivered.toLocaleString()} comparison={`${percent(stats.delivered, stats.sent)} of sent`} />
                <StatCard label="Replies" value={stats.replies.toLocaleString()} comparison={`${percent(stats.replies, stats.delivered)} of delivered`} />
                <StatCard label="Conversions" value={stats.conversions.toLocaleString()} comparison={`${percent(stats.conversions, stats.delivered)} of delivered`} />
            </div>
            <Panel title="Funnel">
                <ol className="grid gap-2">
                    {([["Queued", stats.queued], ["Sent", stats.sent], ["Delivered", stats.delivered], ["Read (WhatsApp)", stats.read], ["Replied", stats.replies], ["Converted", stats.conversions], ["Opted out", stats.optOuts]] as const).map(([label, value]) => (
                        <li key={label} className="grid grid-cols-[9rem_1fr_4rem] items-center gap-3 text-sm">
                            <span>{label}</span>
                            <span className="h-2 overflow-hidden rounded-full bg-muted"><span className="block h-full bg-primary" style={{ width: stats.queued ? `${Math.min(100, (value / stats.queued) * 100)}%` : "0%" }} /></span>
                            <span className="text-right tabular-nums">{value.toLocaleString()}</span>
                        </li>
                    ))}
                </ol>
                <p className="text-xs text-muted-foreground">{stats.skipped.toLocaleString()} skipped (opted out, no consent or no channel) · {stats.failed.toLocaleString()} failed{stats.creditsUsed ? ` · ${stats.creditsUsed} SMS credits used` : ""}</p>
            </Panel>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <div className="grid content-start gap-6">
                    <Replies campaignId={campaignId} />
                    <FailedRecipients campaignId={campaignId} />
                    <Panel title="Timeline">
                        {!timeline ? <Skeleton className="h-16" /> : timeline.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : (
                            <ul className="grid gap-2 text-sm">{timeline.map(event => <li key={`${event.type}-${event.at}`}><RelativeTime at={event.at} /> · {event.summary}</li>)}</ul>
                        )}
                    </Panel>
                </div>
                <div className="grid content-start gap-6">
                    <Panel title="Message">
                        {template ? <PhonePreview channel="whatsapp" body={template.body} footer={template.footer} buttons={template.buttons} senderName="Your business" templateStatus={template.status} />
                            : <PhonePreview channel="sms" body={campaign.message.smsBody ?? campaign.message.body} senderName="Your business" />}
                    </Panel>
                    {estimate && (
                        <Panel title="Cost estimate">
                            <dl className="grid grid-cols-[1fr_auto] gap-1 text-sm">
                                <dt className="text-muted-foreground">WhatsApp</dt><dd><Money minor={estimate.whatsappCostMinor} currency={estimate.currency} /></dd>
                                <dt className="text-muted-foreground">SMS credits</dt><dd>{estimate.smsCredits}</dd>
                            </dl>
                        </Panel>
                    )}
                </div>
            </div>
            <ConfirmDialog open={cancelling} onOpenChange={setCancelling} title="Cancel this campaign?" destructive confirmLabel="Cancel campaign"
                consequence={`Messages not sent yet will be stopped. ${stats.sent.toLocaleString()} already sent are unaffected.`}
                onConfirm={async () => { await run(() => cancel({ businessId, campaignId })) }} />
        </PageBody>
    )
}

function Replies({ campaignId }: { campaignId: Id<"campaigns"> }) {
    const { results, status, loadMore } = useWorkspacePaginatedQuery(api.campaigns.queries.replies, { campaignId }, 20)
    return (
        <Panel title="Replies">
            <DataTable rows={results} getRowId={row => row.contactId} loading={status === "LoadingFirstPage"}
                loadMore={status === "CanLoadMore" ? () => loadMore(20) : undefined} loadingMore={status === "LoadingMore"}
                empty={<p className="text-sm text-muted-foreground">No replies yet.</p>}
                columns={[
                    { id: "contact", header: "Contact", accessorFn: row => row.contactName ?? row.phone, cell: ({ row }) => row.original.conversationId
                        ? <Link className="underline-offset-4 hover:underline" href={`/dashboard/inbox/${row.original.conversationId}`}>{row.original.contactName ?? row.original.phone}</Link>
                        : row.original.contactName ?? row.original.phone },
                    { id: "replied", header: "Replied", accessorFn: row => row.repliedAt, cell: ({ row }) => <RelativeTime at={row.original.repliedAt} /> },
                ]} />
        </Panel>
    )
}

function FailedRecipients({ campaignId }: { campaignId: Id<"campaigns"> }) {
    const { results, status, loadMore } = useWorkspacePaginatedQuery(api.campaigns.queries.recipients, { campaignId, status: "failed" }, 20)
    if (status !== "LoadingFirstPage" && results.length === 0) return null
    return (
        <Panel title="Failed deliveries">
            <DataTable rows={results} getRowId={row => row._id} loading={status === "LoadingFirstPage"}
                loadMore={status === "CanLoadMore" ? () => loadMore(20) : undefined} loadingMore={status === "LoadingMore"} empty={null}
                columns={[
                    { id: "contact", header: "Contact", accessorFn: row => row.contactName ?? row.phone },
                    { id: "channel", header: "Channel", accessorFn: row => row.channel === "sms" ? "SMS" : "WhatsApp" },
                    { id: "reason", header: "Reason", accessorFn: row => row.skipReason ? FAILURE_REASON_LABELS[row.skipReason as FailureReason] : "Unknown" },
                ]} />
        </Panel>
    )
}
