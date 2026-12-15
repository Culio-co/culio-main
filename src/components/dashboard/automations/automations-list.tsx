"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, type ComponentType } from "react"
import { IconBolt, IconCake, IconCalendarEvent, IconCash, IconHeartHandshake, IconMessageCircle, IconPlus, IconQrcode, IconRefresh, IconRoute, IconStar, IconUsersPlus } from "@tabler/icons-react"
import { useConvexAuth, useMutation } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import { ButtonSkeleton, DataTable, EmptyState, LineSkeleton, PageBody, Pill, PageHeader, RowsSkeleton, PermissionGate, RelativeTime, StatusBadge, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Skeleton } from "@/components/ui/skeleton"
import { ChannelGlyph } from "@/components/dashboard/messaging"
import { cn } from "@/lib/utils"

const TEMPLATE_ICONS: Record<string, ComponentType<{ className?: string }>> = {
    lead_capture: IconQrcode, enquiry_follow_up: IconMessageCircle, appointment_reminder: IconCalendarEvent, birthday: IconCake,
    payment_reminder: IconCash, post_service: IconHeartHandshake, referral_request: IconUsersPlus, review_request: IconStar, winback: IconRefresh,
}
const CHANNEL_TINTS = { whatsapp: "bg-green-600", sms: "bg-sky-500", both: "bg-orange-500" } as const

/** Spec §7.6 list and template gallery; `?new=1&template=<systemKey>` creates from a template (§5.11). */
export function AutomationsList() {
    const router = useRouter()
    const search = useSearchParams()
    const run = useRunAction()
    const { businessId, can } = useWorkspace()
    const { isAuthenticated } = useConvexAuth()
    const { results, status, loadMore } = useWorkspacePaginatedQuery(api.automations.queries.list, {}, 25)
    const templates = useWorkspaceQuery(api.automations.queries.templates, {})
    const createFromTemplate = useMutation(api.automations.mutations.createFromTemplate)
    const create = useMutation(api.automations.mutations.create)
    const activate = useMutation(api.automations.mutations.activate)
    const pause = useMutation(api.automations.mutations.pause)
    const started = useRef(false)
    const manage = can("automations.manage")

    useEffect(() => {
        const systemKey = search.get("template")
        if (started.current || !manage || !isAuthenticated || search.get("new") !== "1" || !systemKey) return
        started.current = true
        void run(() => createFromTemplate({ businessId, systemKey })).then(id => { if (id) router.replace(`/dashboard/automations/${id}`) })
    }, [search, manage, isAuthenticated, businessId, createFromTemplate, router, run])

    async function startFromTemplate(systemKey: string) {
        const id = await run(() => createFromTemplate({ businessId, systemKey }))
        if (id) router.push(`/dashboard/automations/${id}`)
    }

    return (
        <PageBody>
            <PageHeader title="Automations" description="Automations follow up with customers even when your team is busy."
                actions={<PermissionGate permission="automations.manage"><Button size="md" onClick={async () => {
                    const id = await run(() => create({ businessId, name: "New automation" }))
                    if (id) router.push(`/dashboard/automations/${id}`)
                }}><IconPlus aria-hidden /> New automation</Button></PermissionGate>} />
            <DataTable rows={results} getRowId={row => row._id} loading={status === "LoadingFirstPage"}
                loadMore={status === "CanLoadMore" ? () => loadMore(25) : undefined} loadingMore={status === "LoadingMore"}
                empty={<EmptyState icon={<IconRoute aria-hidden />} title="No automations yet" body="Pick a template below: it's ready to use, and you can change every step." />}
                columns={[
                    { id: "name", header: "Name", accessorFn: row => row.name, cell: ({ row }) => <Link className="font-medium underline-offset-4 hover:underline" href={`/dashboard/automations/${row.original._id}`}>{row.original.name}</Link> },
                    { id: "trigger", header: "Trigger", accessorFn: row => row.triggerLabel, cell: ({ row }) => <span className="text-muted-foreground">{row.original.triggerLabel}</span> },
                    { id: "channel", header: "Channel", accessorFn: row => row.channels.join(", "), cell: ({ row }) => <span className="flex gap-1">{row.original.channels.map(channel => <ChannelGlyph key={channel} channel={channel as "whatsapp" | "sms"} />)}</span> },
                    { id: "status", header: "Status", accessorFn: row => row.status, meta: { skeleton: "pill" }, cell: ({ row }) => {
                        const automation = row.original
                        if (!manage || (automation.status !== "active" && automation.status !== "paused")) return <StatusBadge status={automation.status} />
                        return (
                            <label className="flex items-center gap-2">
                                <Switch checked={automation.status === "active"} aria-label={automation.status === "active" ? `Pause ${automation.name}` : `Activate ${automation.name}`}
                                    onCheckedChange={checked => run(() => checked ? activate({ businessId, automationId: automation._id }) : pause({ businessId, automationId: automation._id }))} />
                                <span className="text-sm">{automation.status === "active" ? "Active" : "Paused"}</span>
                            </label>
                        )
                    } },
                    { id: "entered", header: "Contacts entered", accessorFn: row => row.stats.entered },
                    { id: "replies", header: "Replies", accessorFn: row => row.stats.replies },
                    { id: "conversions", header: "Conversions", accessorFn: row => row.stats.conversions },
                    { id: "last", header: "Last run", accessorFn: row => row.lastRunAt ?? 0, cell: ({ row }) => <span className="text-muted-foreground">{row.original.lastRunAt ? <RelativeTime at={row.original.lastRunAt} /> : "—"}</span> },
                ]} />
            <section aria-labelledby="automation-templates" className="grid gap-3">
                <div>
                    <h2 id="automation-templates" className="text-base font-medium tracking-tight">Templates</h2>
                    <p className="mt-0.5 text-sm text-muted-foreground">Ready to use, and you can change every step.</p>
                </div>
                {!templates ? (
                    <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                        <RowsSkeleton label="Loading templates…" as="li" rows={9} className="flex min-w-0 flex-col rounded-xl border border-edge bg-card">
                            {index => <>
                                <div aria-hidden className="flex flex-1 flex-col gap-3 p-4">
                                    <div className="flex items-start justify-between gap-3">
                                        <Skeleton className="size-9 shrink-0 rounded-lg" />
                                        <Skeleton className="h-5.5 w-16 rounded-md" />
                                    </div>
                                    <div className="text-sm">
                                        <LineSkeleton className="font-medium" bar={["w-36", "w-44", "w-32"][index % 3]} />
                                        <LineSkeleton className="mt-1" bar="w-full" />
                                        <LineSkeleton bar="w-3/5" />
                                    </div>
                                </div>
                                <div aria-hidden className="flex min-h-12 items-center justify-between gap-2 border-t border-edge px-4 py-2">
                                    <LineSkeleton className="text-xs" bar="w-16" />
                                    {manage && <ButtonSkeleton size="sm" className="w-24" />}
                                </div>
                            </>}
                        </RowsSkeleton>
                    </ul>
                ) : (
                    <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                        {templates.map(template => {
                            const Icon = TEMPLATE_ICONS[template.category] ?? IconBolt
                            return (
                                <li key={template.systemKey} className="flex min-w-0 flex-col rounded-xl border border-edge bg-card">
                                    <div className="flex flex-1 flex-col gap-3 p-4">
                                        <div className="flex items-start justify-between gap-3">
                                            <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-lg text-white", CHANNEL_TINTS[template.channel])}>
                                                <Icon className="size-4.5" />
                                            </span>
                                            <Pill>{template.steps} steps</Pill>
                                        </div>
                                        <div>
                                            <h3 className="text-sm font-medium">{template.name}</h3>
                                            <p className="mt-1 text-sm text-muted-foreground">{template.description}</p>
                                        </div>
                                    </div>
                                    <div className="flex min-h-12 items-center justify-between gap-2 border-t border-edge px-4 py-2">
                                        <span className="text-xs text-muted-foreground">{template.channel === "sms" ? "SMS" : template.channel === "whatsapp" ? "WhatsApp" : "WhatsApp + SMS"}</span>
                                        {manage && <Button size="sm" variant="outline" onClick={() => startFromTemplate(template.systemKey)}>Use template</Button>}
                                    </div>
                                </li>
                            )
                        })}
                    </ul>
                )}
            </section>
        </PageBody>
    )
}
