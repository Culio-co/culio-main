"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { useMutation } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import { EmptyState, PageBody, PageHeader, PageTabs, PermissionGate, RelativeTime, StatusBadge, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ChannelGlyph } from "@/components/dashboard/messaging"
import { LinkButton, selectClass } from "@/components/dashboard/messaging/form"
import { CATEGORY_LABELS, INDUSTRIES } from "./labels"

function ChannelBadges({ channel }: { channel: "whatsapp" | "sms" | "both" }) {
    return (
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
            {channel !== "sms" && <ChannelGlyph channel="whatsapp" />}{channel !== "whatsapp" && <ChannelGlyph channel="sms" />}
            {channel === "both" ? "WhatsApp + SMS" : channel === "sms" ? "SMS" : "WhatsApp"}
        </span>
    )
}

/** Spec §7.7 library: "My templates" and the "Culio library". */
export function TemplatesLibrary() {
    const search = useSearchParams()
    const tab = search.get("tab") === "library" ? "library" : "mine"
    return (
        <PageBody>
            <PageHeader title="Templates" description="Reusable WhatsApp and SMS messages for campaigns, automations and the Inbox."
                actions={<PermissionGate permission="templates.manage"><LinkButton variant="bevel" href="/dashboard/templates/new">Create template</LinkButton></PermissionGate>} />
            <PageTabs active={tab === "library" ? "/dashboard/templates?tab=library" : "/dashboard/templates"}
                tabs={[{ label: "My templates", href: "/dashboard/templates" }, { label: "Culio library", href: "/dashboard/templates?tab=library" }]} />
            {tab === "library" ? <Library /> : <MyTemplates />}
        </PageBody>
    )
}

function MyTemplates() {
    const [status, setStatus] = useState("")
    const [channel, setChannel] = useState("")
    const { results, status: loading, loadMore } = useWorkspacePaginatedQuery(api.templates.queries.list, {
        status: (status || undefined) as never, channel: (channel || undefined) as never,
    }, 24)
    return (
        <div className="grid gap-4">
            <div className="flex flex-wrap gap-3" role="group" aria-label="Filters">
                <label className="grid gap-1 text-sm">Status
                    <select className={selectClass} value={status} onChange={event => setStatus(event.target.value)}>
                        <option value="">All (not archived)</option><option value="draft">Draft</option><option value="submitted">Pending approval</option>
                        <option value="approved">Approved</option><option value="rejected">Rejected</option><option value="archived">Archived</option>
                    </select>
                </label>
                <label className="grid gap-1 text-sm">Channel
                    <select className={selectClass} value={channel} onChange={event => setChannel(event.target.value)}>
                        <option value="">All channels</option><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option><option value="both">Both</option>
                    </select>
                </label>
            </div>
            {loading === "LoadingFirstPage" ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-40" />)}</div>
                : results.length === 0 ? (
                    <EmptyState title="No templates yet" body="Start from a proven message in the Culio library, or write your own."
                        actions={<><LinkButton variant="bevel" href="/dashboard/templates?tab=library">Browse the library</LinkButton><PermissionGate permission="templates.manage"><LinkButton variant="outline" href="/dashboard/templates/new">Create template</LinkButton></PermissionGate></>} />
                ) : (
                    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {results.map(template => (
                            <li key={template._id}>
                                <Link href={`/dashboard/templates/${template._id}`} className="flex h-full flex-col gap-2 rounded-xl border bg-card p-4 transition-colors hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-ring">
                                    <span className="flex items-start justify-between gap-2"><span className="font-medium">{template.name}</span><StatusBadge status={template.status === "submitted" ? "pending_approval" : template.status} /></span>
                                    <ChannelBadges channel={template.channel} />
                                    <span className="line-clamp-3 text-sm text-muted-foreground">{template.body}</span>
                                    <span className="mt-auto text-xs text-muted-foreground">{CATEGORY_LABELS[template.category] ?? template.category}{template.lastUsedAt ? <> · used <RelativeTime at={template.lastUsedAt} /></> : ""}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            {loading === "CanLoadMore" && <Button variant="outline" onClick={() => loadMore(24)}>Load more</Button>}
        </div>
    )
}

function Library() {
    const router = useRouter()
    const run = useRunAction()
    const { businessId, business } = useWorkspace()
    const [industry, setIndustry] = useState(business.industry ?? "")
    const [category, setCategory] = useState("")
    const [channel, setChannel] = useState("")
    const entries = useWorkspaceQuery(api.templates.queries.library, {
        industry: industry || undefined, category: category || undefined, channel: (channel || undefined) as never,
    })
    const clone = useMutation(api.templates.mutations.useSystem)
    const { can } = useWorkspace()
    return (
        <div className="grid gap-4">
            <div className="flex flex-wrap gap-3" role="group" aria-label="Filters">
                <label className="grid gap-1 text-sm">Industry
                    <select className={selectClass} value={industry} onChange={event => setIndustry(event.target.value)}>
                        <option value="">All industries</option>{INDUSTRIES.map(name => <option key={name} value={name}>{name}</option>)}
                    </select>
                </label>
                <label className="grid gap-1 text-sm">Goal
                    <select className={selectClass} value={category} onChange={event => setCategory(event.target.value)}>
                        <option value="">All goals</option>{Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                </label>
                <label className="grid gap-1 text-sm">Channel
                    <select className={selectClass} value={channel} onChange={event => setChannel(event.target.value)}>
                        <option value="">All channels</option><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option>
                    </select>
                </label>
            </div>
            {!entries ? <Skeleton className="h-40" /> : entries.length === 0 ? <EmptyState title="No templates match" body="Try another industry or goal." /> : (
                <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {entries.map(entry => (
                        <li key={entry.systemKey} className="flex flex-col gap-2 rounded-xl border bg-card p-4">
                            <span className="font-medium">{entry.name}</span>
                            <ChannelBadges channel={entry.channel} />
                            <p className="text-sm">{entry.body}</p>
                            <p className="text-xs text-muted-foreground">Best for: {entry.bestFor} · about {entry.setupMinutes} min to set up</p>
                            <div className="mt-auto flex items-center gap-2 pt-2">
                                {can("templates.manage") && (
                                    <Button size="sm" variant={entry.inBusiness ? "outline" : "bevel"} onClick={async () => {
                                        const id = await run(() => clone({ businessId, systemKey: entry.systemKey }))
                                        if (id) router.push(`/dashboard/templates/${id}`)
                                    }}>{entry.inBusiness ? "Use again" : "Use template"}</Button>
                                )}
                                {entry.inBusiness && <span className="text-xs text-muted-foreground">Already in your templates</span>}
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
}
