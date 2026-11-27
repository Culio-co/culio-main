"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef } from "react"
import { useConvexAuth, useMutation } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import { DataTable, EmptyState, PageBody, PageHeader, PermissionGate, RelativeTime, StatusBadge, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Skeleton } from "@/components/ui/skeleton"
import { ChannelGlyph } from "@/components/dashboard/messaging"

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
                actions={<PermissionGate permission="automations.manage"><Button variant="outline" onClick={async () => {
                    const id = await run(() => create({ businessId, name: "New automation" }))
                    if (id) router.push(`/dashboard/automations/${id}`)
                }}>Start from scratch</Button></PermissionGate>} />
            <DataTable rows={results} getRowId={row => row._id} loading={status === "LoadingFirstPage"}
                loadMore={status === "CanLoadMore" ? () => loadMore(25) : undefined} loadingMore={status === "LoadingMore"}
                empty={<EmptyState title="No automations yet" body="Pick a template below: it's ready to use, and you can change every step." />}
                columns={[
                    { id: "name", header: "Name", accessorFn: row => row.name, cell: ({ row }) => <Link className="font-medium underline-offset-4 hover:underline" href={`/dashboard/automations/${row.original._id}`}>{row.original.name}</Link> },
                    { id: "trigger", header: "Trigger", accessorFn: row => row.triggerLabel },
                    { id: "channel", header: "Channel", accessorFn: row => row.channels.join(", "), cell: ({ row }) => <span className="flex gap-1">{row.original.channels.map(channel => <ChannelGlyph key={channel} channel={channel as "whatsapp" | "sms"} />)}</span> },
                    { id: "status", header: "Status", accessorFn: row => row.status, cell: ({ row }) => {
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
                    { id: "last", header: "Last run", accessorFn: row => row.lastRunAt ?? 0, cell: ({ row }) => row.original.lastRunAt ? <RelativeTime at={row.original.lastRunAt} /> : "—" },
                ]} />
            <section className="grid gap-3">
                <h2 className="text-lg font-semibold">Templates</h2>
                {!templates ? <Skeleton className="h-40" /> : (
                    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {templates.map(template => (
                            <li key={template.systemKey} className="flex flex-col gap-2 rounded-xl border bg-card p-4">
                                <span className="font-medium">{template.name}</span>
                                <p className="text-sm text-muted-foreground">{template.description}</p>
                                <p className="text-xs text-muted-foreground">{template.steps} steps · {template.channel === "sms" ? "SMS" : template.channel === "whatsapp" ? "WhatsApp" : "WhatsApp + SMS"}</p>
                                {manage && <Button size="sm" variant="bevel" className="mt-auto w-fit" onClick={() => startFromTemplate(template.systemKey)}>Use template</Button>}
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </PageBody>
    )
}
