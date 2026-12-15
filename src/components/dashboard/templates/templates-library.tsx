"use client"

import { SearchIcon } from "@/components/ui/search-icon"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { useMutation } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import { IconPlus, IconTemplate } from "@tabler/icons-react"
import type { ReactNode } from "react"
import { ButtonSkeleton, EmptyState, FilterBar, LineSkeleton, PageBody, PageHeader, PageTabs, PermissionGate, Pill, RelativeTime, RowsSkeleton, selectClassName, StatusBadge, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ChannelGlyph } from "@/components/dashboard/messaging"
import { LinkButton } from "@/components/dashboard/messaging/form"
import { CATEGORY_LABELS, INDUSTRIES } from "./labels"

function ChannelBadges({ channel }: { channel: "whatsapp" | "sms" | "both" }) {
    return (
        <span className="flex items-center gap-1 text-xs whitespace-nowrap text-muted-foreground">
            {channel !== "sms" && <ChannelGlyph channel="whatsapp" />}{channel !== "whatsapp" && <ChannelGlyph channel="sms" />}
            {channel === "both" ? "WhatsApp + SMS" : channel === "sms" ? "SMS" : "WhatsApp"}
        </span>
    )
}

/** A compact toolbar select with its label inline. */
function ToolbarSelect({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
    return (
        <label className="inline-flex min-w-0 items-center gap-2 text-sm text-muted-foreground">{label}
            <select className={selectClassName} value={value} onChange={event => onChange(event.target.value)}>{children}</select>
        </label>
    )
}

const templateCardClassName = "flex h-full min-w-0 flex-col gap-3 rounded-xl border border-edge bg-card p-4 transition-colors"
const gridClassName = "grid gap-3 md:grid-cols-2 xl:grid-cols-3"

/** Spec §7.7 library: "My templates" and the "Culio library". */
export function TemplatesLibrary() {
    const search = useSearchParams()
    const tab = search.get("tab") === "library" ? "library" : "mine"
    return (
        <PageBody>
            <PageHeader title="Templates" description="Reusable WhatsApp and SMS messages for campaigns, automations and the Inbox."
                actions={<PermissionGate permission="templates.manage"><LinkButton href="/dashboard/templates/new"><IconPlus aria-hidden /> Create template</LinkButton></PermissionGate>} />
            <PageTabs active={tab === "library" ? "/dashboard/templates?tab=library" : "/dashboard/templates"}
                tabs={[{ label: "My templates", href: "/dashboard/templates" }, { label: "Culio library", href: "/dashboard/templates?tab=library" }]} />
            {tab === "library" ? <Library /> : <MyTemplates />}
        </PageBody>
    )
}

/** Template cards with their name, message, tag and channel still to come. Library cards also carry "Best for" and a button. */
function CardsSkeleton({ library, manage = false }: { library: boolean; manage?: boolean }) {
    return (
        <ul className={gridClassName}>
            <RowsSkeleton label="Loading templates…" as="li" rows={6} className={templateCardClassName}>
                {index => <>
                    <span aria-hidden className="flex items-start justify-between gap-2 text-sm">
                        <LineSkeleton className="font-medium" bar={["w-36", "w-28", "w-40"][index % 3]} />
                        {library ? <LineSkeleton className="text-xs" bar="w-16" /> : <Skeleton className="h-5.5 w-16 rounded-md" />}
                    </span>
                    <span aria-hidden className="grid text-sm">
                        <LineSkeleton bar="w-full" /><LineSkeleton bar="w-full" /><LineSkeleton bar={index % 2 ? "w-1/2" : "w-3/4"} />
                    </span>
                    {/* "Best for …" often wraps, which sets the height of the whole grid row. */}
                    {library && <span aria-hidden className="grid text-xs"><LineSkeleton bar="w-full" />{index % 3 === 0 && <LineSkeleton bar="w-24" />}</span>}
                    <span aria-hidden className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-edge pt-3">
                        <Skeleton className="h-5.5 w-20 rounded-md" />
                        {library ? manage && <ButtonSkeleton size="sm" className="w-24" /> : <LineSkeleton className="text-xs" bar="w-20" />}
                    </span>
                </>}
            </RowsSkeleton>
        </ul>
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
            <FilterBar>
                <ToolbarSelect label="Status" value={status} onChange={setStatus}>
                    <option value="">All (not archived)</option><option value="draft">Draft</option><option value="submitted">Pending approval</option>
                    <option value="approved">Approved</option><option value="rejected">Rejected</option><option value="archived">Archived</option>
                </ToolbarSelect>
                <ToolbarSelect label="Channel" value={channel} onChange={setChannel}>
                    <option value="">All channels</option><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option><option value="both">Both</option>
                </ToolbarSelect>
            </FilterBar>
            {loading === "LoadingFirstPage" ? <CardsSkeleton library={false} />
                : results.length === 0 ? (
                    <EmptyState icon={<IconTemplate aria-hidden />} title="No templates yet" body="Start from a proven message in the Culio library, or write your own."
                        actions={<><PermissionGate permission="templates.manage"><LinkButton variant="outline" href="/dashboard/templates/new">Create template</LinkButton></PermissionGate><LinkButton href="/dashboard/templates?tab=library">Browse the library</LinkButton></>} />
                ) : (
                    <ul className={gridClassName}>
                        {results.map(template => (
                            <li key={template._id} className="min-w-0">
                                <Link href={`/dashboard/templates/${template._id}`} className={`${templateCardClassName} hover:border-primary/40 hover:shadow-xs`}>
                                    <span className="flex items-start justify-between gap-2">
                                        <span className="min-w-0 text-sm font-medium wrap-anywhere">{template.name}</span>
                                        <StatusBadge status={template.status === "submitted" ? "pending_approval" : template.status} />
                                    </span>
                                    <span className="line-clamp-3 text-sm text-muted-foreground">{template.body}</span>
                                    <span className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-edge pt-3">
                                        <Pill tone="orange">{CATEGORY_LABELS[template.category] ?? template.category}</Pill>
                                        <span className="flex items-center gap-2 text-xs text-muted-foreground">
                                            <ChannelBadges channel={template.channel} />
                                            {template.lastUsedAt && <span>· used <RelativeTime at={template.lastUsedAt} /></span>}
                                        </span>
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            {loading === "CanLoadMore" && <Button variant="outline" size="sm" className="justify-self-center" onClick={() => loadMore(24)}>Load more</Button>}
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
            <FilterBar>
                <ToolbarSelect label="Industry" value={industry} onChange={setIndustry}>
                    <option value="">All industries</option>{INDUSTRIES.map(name => <option key={name} value={name}>{name}</option>)}
                </ToolbarSelect>
                <ToolbarSelect label="Goal" value={category} onChange={setCategory}>
                    <option value="">All goals</option>{Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </ToolbarSelect>
                <ToolbarSelect label="Channel" value={channel} onChange={setChannel}>
                    <option value="">All channels</option><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option>
                </ToolbarSelect>
            </FilterBar>
            {!entries ? <CardsSkeleton library manage={can("templates.manage")} /> : entries.length === 0 ? <EmptyState icon={<SearchIcon aria-hidden />} title="No templates match" body="Try another industry or goal." /> : (
                <ul className={gridClassName}>
                    {entries.map(entry => (
                        <li key={entry.systemKey} className={templateCardClassName}>
                            <span className="flex items-start justify-between gap-2">
                                <span className="min-w-0 text-sm font-medium wrap-anywhere">{entry.name}</span>
                                <ChannelBadges channel={entry.channel} />
                            </span>
                            <p className="line-clamp-4 text-sm text-muted-foreground before:content-['“'] after:content-['”']">{entry.body}</p>
                            <p className="text-xs text-muted-foreground">Best for: {entry.bestFor} · about {entry.setupMinutes} min to set up</p>
                            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-edge pt-3">
                                <Pill tone="orange">{CATEGORY_LABELS[entry.category] ?? entry.category}</Pill>
                                <span className="flex items-center gap-2">
                                    {entry.inBusiness && <span className="text-xs text-muted-foreground">Already in your templates</span>}
                                    {can("templates.manage") && (
                                        <Button size="sm" variant={entry.inBusiness ? "outline" : "default"} onClick={async () => {
                                            const id = await run(() => clone({ businessId, systemKey: entry.systemKey }))
                                            if (id) router.push(`/dashboard/templates/${id}`)
                                        }}>{entry.inBusiness ? "Use again" : "Use template"}</Button>
                                    )}
                                </span>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
}
