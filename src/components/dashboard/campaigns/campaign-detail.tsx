"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import type { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { IconChecks, IconMessageReply, IconSend, IconTargetArrow } from "@tabler/icons-react"
import { BackLink, ConfirmDialog, DataTable, LineSkeleton, Money, PageBody, PageHeader, RelativeTime, RowsSkeleton, StatCard, StatGrid, StatusBadge, SystemBanner, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { FAILURE_REASON_LABELS, PhonePreview, PhonePreviewSkeleton, type FailureReason } from "@/components/dashboard/messaging"
import { FormField, LinkButton, Panel } from "@/components/dashboard/messaging/form"
import type { ReactNode } from "react"
import type { FunctionReturnType } from "convex/server"
import { cn } from "@/lib/utils"
import { GOAL_LABELS, STRATEGY_LABELS } from "./labels"

const funnelLabels = ["Queued", "Sent", "Delivered", "Read (WhatsApp)", "Replied", "Converted", "Opted out"]
const funnelRowClassName = "grid grid-cols-[minmax(6rem,9rem)_1fr_4rem] items-center gap-3 text-sm"
const timelineRowClassName = "relative flex flex-wrap justify-between gap-x-3 gap-y-0.5 py-2.5 pl-5 before:absolute before:top-4 before:-left-[5.5px] before:size-2.5 before:rounded-full before:border-2 before:bg-card"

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
    if (!data) return <DetailSkeleton campaignId={campaignId} timeline={timeline} />
    const { campaign, stats, template, segment } = data
    const estimate = campaign.estimate
    const active = campaign.status === "running" || campaign.status === "scheduled"

    return (
        <PageBody>
            <PageHeader title={campaign.name} breadcrumb={<BackLink href="/dashboard/campaigns">Campaigns</BackLink>}
                description={`${GOAL_LABELS[campaign.goal]} · ${STRATEGY_LABELS[campaign.channelStrategy]} · ${segment ? segment.name : campaign.audience.type === "contacts" ? "Chosen contacts" : "No audience"}`}
                actions={<div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={campaign.status} />
                    {(active || campaign.status === "pending_approval") && can("campaigns.send") && <Button size="md" variant="ghost" onClick={() => setCancelling(true)}>Cancel</Button>}
                    {can("campaigns.manage") && <Button size="md" variant="outline" onClick={async () => { const id = await run(() => duplicate({ businessId, campaignId })); if (id) router.push(`/dashboard/campaigns/${id}/edit`) }}>Duplicate</Button>}
                    {campaign.status === "draft" && can("campaigns.manage") && <LinkButton href={`/dashboard/campaigns/${campaign._id}/edit`}>Continue editing</LinkButton>}
                </div>} />
            {campaign.status === "scheduled" && campaign.scheduledAt && <SystemBanner>Scheduled for {new Date(campaign.scheduledAt).toLocaleString()}.</SystemBanner>}
            {campaign.status === "failed" && <SystemBanner severity="critical">This campaign could not be sent: {campaign.failureDetail}</SystemBanner>}
            {campaign.status === "pending_approval" && (
                <Panel title="Waiting for approval">
                    {can("campaigns.approve") ? (
                        <div className="flex flex-wrap items-end gap-3">
                            <Button size="md" onClick={async () => { const done = await run(() => approve({ businessId, campaignId })); if (done !== undefined) toast.success("Approved") }}>Approve and send</Button>
                            <FormField id="reject-reason" label="Or request changes" className="min-w-64 flex-1"><Input id="reject-reason" value={rejectReason} onChange={event => setRejectReason(event.target.value)} placeholder="What should change?" /></FormField>
                            <Button size="md" variant="outline" disabled={!rejectReason.trim()} onClick={() => run(() => reject({ businessId, campaignId, reason: rejectReason }))}>Request changes</Button>
                        </div>
                    ) : <p className="text-sm text-muted-foreground">An owner or admin will review it.</p>}
                </Panel>
            )}
            <StatGrid label="Campaign results">
                <StatCard label="Sent" icon={<IconSend aria-hidden />} tint="orange" value={stats.sent.toLocaleString()} comparison={estimate ? `of ${estimate.audience.toLocaleString()} in the audience` : undefined} />
                <StatCard label="Delivered" icon={<IconChecks aria-hidden />} tint="sky" value={stats.delivered.toLocaleString()} comparison={`${percent(stats.delivered, stats.sent)} of sent`} />
                <StatCard label="Replies" icon={<IconMessageReply aria-hidden />} tint="green" value={stats.replies.toLocaleString()} comparison={`${percent(stats.replies, stats.delivered)} of delivered`} />
                <StatCard label="Conversions" icon={<IconTargetArrow aria-hidden />} tint="indigo" value={stats.conversions.toLocaleString()} comparison={`${percent(stats.conversions, stats.delivered)} of delivered`} />
            </StatGrid>
            <Panel title="Funnel">
                <ol className="grid gap-3">
                    {([["Queued", stats.queued], ["Sent", stats.sent], ["Delivered", stats.delivered], ["Read (WhatsApp)", stats.read], ["Replied", stats.replies], ["Converted", stats.conversions], ["Opted out", stats.optOuts]] as const).map(([label, value]) => (
                        <li key={label} className={funnelRowClassName}>
                            <span className="text-muted-foreground">{label}</span>
                            <span className="h-2 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: stats.queued ? `${Math.min(100, (value / stats.queued) * 100)}%` : "0%" }} /></span>
                            <span className="text-right font-medium tabular-nums">{value.toLocaleString()}</span>
                        </li>
                    ))}
                </ol>
                <p className="border-t border-edge pt-3 text-xs text-muted-foreground">{stats.skipped.toLocaleString()} skipped (opted out, no consent or no channel) · {stats.failed.toLocaleString()} failed{stats.creditsUsed ? ` · ${stats.creditsUsed} SMS credits used` : ""}</p>
            </Panel>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <div className="grid min-w-0 content-start gap-5">
                    <Replies campaignId={campaignId} />
                    <FailedRecipients campaignId={campaignId} />
                    <TimelinePanel timeline={timeline} />
                </div>
                <div className="grid content-start gap-5 lg:sticky lg:top-4 lg:self-start">
                    <Panel title="Message" bodyClassName="justify-items-center bg-muted/30">
                        {template ? <PhonePreview channel="whatsapp" body={template.body} footer={template.footer} buttons={template.buttons} senderName="Your business" templateStatus={template.status} />
                            : <PhonePreview channel="sms" body={campaign.message.smsBody ?? campaign.message.body} senderName="Your business" />}
                    </Panel>
                    {estimate && (
                        <Panel title="Cost estimate">
                            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
                                <dt className="text-muted-foreground">WhatsApp</dt><dd className="text-right font-medium tabular-nums"><Money minor={estimate.whatsappCostMinor} currency={estimate.currency} /></dd>
                                <dt className="text-muted-foreground">SMS credits</dt><dd className="text-right font-medium tabular-nums">{estimate.smsCredits}</dd>
                            </dl>
                        </Panel>
                    )}
                </div>
            </div>
            <ConfirmDialog open={cancelling} onOpenChange={setCancelling} title="Cancel this campaign?" destructive confirmLabel="Cancel campaign" pendingLabel="Cancelling…"
                consequence={`Messages not sent yet will be stopped. ${stats.sent.toLocaleString()} already sent are unaffected.`}
                onConfirm={async () => { await run(() => cancel({ businessId, campaignId })) }} />
        </PageBody>
    )
}

function TimelinePanel({ timeline }: { timeline: FunctionReturnType<typeof api.campaigns.queries.timeline> | undefined }) {
    return (
        <Panel title="Timeline">
            {timeline?.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : (
                <ul className="ml-1.5 grid border-l border-edge text-sm">
                    {!timeline ? (
                        <RowsSkeleton label="Loading timeline…" as="li" rows={3} className={cn(timelineRowClassName, "before:border-muted")}>
                            {index => <>
                                <LineSkeleton bar={["w-56", "w-44", "w-64"][index]} />
                                <LineSkeleton className="text-xs" bar="w-14" />
                            </>}
                        </RowsSkeleton>
                    ) : timeline.map(event => (
                        <li key={`${event.type}-${event.at}`} className={cn(timelineRowClassName, "before:border-primary")}>
                            <span>{event.summary}</span>
                            <span className="text-xs text-muted-foreground"><RelativeTime at={event.at} /></span>
                        </li>
                    ))}
                </ul>
            )}
        </Panel>
    )
}

/** The loaded page's frame: real stat cards, funnel labels and panels, with bars where the campaign's numbers and words go. */
function DetailSkeleton({ campaignId, timeline }: { campaignId: Id<"campaigns">; timeline: FunctionReturnType<typeof api.campaigns.queries.timeline> | undefined }) {
    const value = <LineSkeleton bar="w-14" />
    const comparison = <LineSkeleton bar="w-32" />
    return (
        <PageBody>
            <PageHeader title={<LineSkeleton bar="w-52" />} breadcrumb={<BackLink href="/dashboard/campaigns">Campaigns</BackLink>}
                description={<LineSkeleton bar="w-80" />}
                actions={<div aria-hidden className="flex flex-wrap items-center gap-2">
                    <Skeleton className="h-5.5 w-20 rounded-md" />
                    <Skeleton className="h-9 w-24 rounded-xl" />
                </div>} />
            <StatGrid label="Campaign results">
                <StatCard label="Sent" icon={<IconSend aria-hidden />} tint="orange" value={value} comparison={comparison} />
                <StatCard label="Delivered" icon={<IconChecks aria-hidden />} tint="sky" value={value} comparison={comparison} />
                <StatCard label="Replies" icon={<IconMessageReply aria-hidden />} tint="green" value={value} comparison={comparison} />
                <StatCard label="Conversions" icon={<IconTargetArrow aria-hidden />} tint="indigo" value={value} comparison={comparison} />
            </StatGrid>
            <Panel title="Funnel">
                <ol aria-hidden className="grid gap-3">
                    {funnelLabels.map(label => (
                        <li key={label} className={funnelRowClassName}>
                            <span className="text-muted-foreground">{label}</span>
                            <span className="h-2 animate-pulse rounded-full bg-muted motion-reduce:animate-none" />
                            <LineSkeleton className="justify-end" bar="w-8" />
                        </li>
                    ))}
                </ol>
                <p className="border-t border-edge pt-3 text-xs"><LineSkeleton bar="w-72" /></p>
            </Panel>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <div className="grid min-w-0 content-start gap-5">
                    <Replies campaignId={campaignId} />
                    <TimelinePanel timeline={timeline} />
                </div>
                <div className="grid content-start gap-5 lg:sticky lg:top-4 lg:self-start">
                    <Panel title="Message" bodyClassName="justify-items-center bg-muted/30"><PhonePreviewSkeleton /></Panel>
                </div>
            </div>
            <span role="status" className="sr-only">Loading campaign…</span>
        </PageBody>
    )
}

function Replies({ campaignId }: { campaignId: Id<"campaigns"> }) {
    const { results, status, loadMore } = useWorkspacePaginatedQuery(api.campaigns.queries.replies, { campaignId }, 20)
    return (
        <TableSection title="Replies">
            <DataTable rows={results} getRowId={row => row.contactId} loading={status === "LoadingFirstPage"} loadingRows={3}
                loadMore={status === "CanLoadMore" ? () => loadMore(20) : undefined} loadingMore={status === "LoadingMore"}
                empty={<p className="rounded-xl border border-edge bg-card px-4 py-6 text-center text-sm text-muted-foreground">No replies yet.</p>}
                columns={[
                    { id: "contact", header: "Contact", accessorFn: row => row.contactName ?? row.phone, cell: ({ row }) => row.original.conversationId
                        ? <Link className="font-medium underline-offset-4 hover:underline" href={`/dashboard/inbox/${row.original.conversationId}`}>{row.original.contactName ?? row.original.phone}</Link>
                        : row.original.contactName ?? row.original.phone },
                    { id: "replied", header: "Replied", accessorFn: row => row.repliedAt, cell: ({ row }) => <span className="text-muted-foreground"><RelativeTime at={row.original.repliedAt} /></span> },
                ]} />
        </TableSection>
    )
}

function FailedRecipients({ campaignId }: { campaignId: Id<"campaigns"> }) {
    const { results, status, loadMore } = useWorkspacePaginatedQuery(api.campaigns.queries.recipients, { campaignId, status: "failed" }, 20)
    if (status !== "LoadingFirstPage" && results.length === 0) return null
    return (
        <TableSection title="Failed deliveries">
            <DataTable rows={results} getRowId={row => row._id} loading={status === "LoadingFirstPage"} loadingRows={3}
                loadMore={status === "CanLoadMore" ? () => loadMore(20) : undefined} loadingMore={status === "LoadingMore"} empty={null}
                columns={[
                    { id: "contact", header: "Contact", accessorFn: row => row.contactName ?? row.phone },
                    { id: "channel", header: "Channel", accessorFn: row => row.channel === "sms" ? "SMS" : "WhatsApp" },
                    { id: "reason", header: "Reason", accessorFn: row => row.skipReason ? FAILURE_REASON_LABELS[row.skipReason as FailureReason] : "Unknown",
                        cell: ({ row }) => <span className="text-destructive">{row.original.skipReason ? FAILURE_REASON_LABELS[row.original.skipReason as FailureReason] : "Unknown"}</span> },
                ]} />
        </TableSection>
    )
}

/** A heading over a bare DataTable, so the table card isn't nested inside another card. */
function TableSection({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="grid min-w-0 gap-2.5">
            <h2 className="px-1 text-base font-medium tracking-tight">{title}</h2>
            {children}
        </section>
    )
}
