"use client"

import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import type { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { BLOCK_LABELS, MAX_NODES, requiredBranches, validateGraph, type BlockType, type Graph, type GraphIssue, type GraphNode } from "../../../../convex/automations/graph"
import { IconAlertCircle, IconAlertTriangle, IconCircleCheck, IconClock, IconMessage, IconTrophy, IconUsers } from "@tabler/icons-react"
import { BackLink, ConfirmDialog, LineSkeleton, PageBody, PageHeader, StatCard, StatusBadge, SystemBanner, tabClassName, TabIndicator, tabListClassName, useRunAction, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { FormField, Panel, selectClass } from "@/components/dashboard/messaging/form"
import { cn } from "@/lib/utils"
import { BLOCK_DEFAULTS, BlockIcon, BlockSettings, PALETTE, describeBlock } from "./blocks"
import { RunsPanel, TestPanel } from "./automation-panels"

const FlowCanvas = dynamic(() => import("./flow-canvas").then(module => module.FlowCanvas), { ssr: false, loading: () => <CanvasSkeleton /> })

const SAVE_DELAY_MS = 800
type Reentry = "never" | "after_completion" | "always"
type SaveState = "saved" | "saving" | "unsaved" | "error"
type Tab = "build" | "test" | "runs" | "settings"
const TABS: Array<[Tab, string]> = [["build", "Build"], ["test", "Test"], ["runs", "Runs"], ["settings", "Settings"]]
const REENTRY: Array<[Reentry, string]> = [["never", "Only once per contact"], ["after_completion", "Again after the previous run ends"], ["always", "Every time the trigger happens"]]

/** Event-time id for a new block (never called during render). */
function newBlockId(type: BlockType) {
    return `${type}-${crypto.randomUUID().slice(0, 8)}`
}

const issueKey = (issue: GraphIssue) => `${issue.nodeId ?? ""}|${issue.message}`

/** Blocks in the order a run reaches them (breadth first from the trigger), then any unreachable ones. */
function orderedNodes(graph: Graph): GraphNode[] {
    const start = graph.nodes.find(node => node.type === "trigger")
    const seen = new Set<string>()
    const order: GraphNode[] = []
    const queue = start ? [start.id] : []
    while (queue.length) {
        const id = queue.shift()!
        if (seen.has(id)) continue
        seen.add(id)
        const node = graph.nodes.find(item => item.id === id)
        if (!node) continue
        order.push(node)
        for (const edge of graph.edges) if (edge.source === id) queue.push(edge.target)
    }
    return [...order, ...graph.nodes.filter(node => !seen.has(node.id))]
}

/** Spec §7.6 builder: canvas, block settings, autosave, checklist, activation, testing and runs. */
export function AutomationBuilder({ automationId }: { automationId: Id<"automations"> }) {
    const data = useWorkspaceQuery(api.automations.queries.get, { automationId })
    if (data === undefined) return <BuilderSkeleton />
    // Remount when switching automations so the local draft never leaks between them.
    return <Builder key={automationId} automationId={automationId} data={data} />
}

type Data = NonNullable<ReturnType<typeof useWorkspaceQuery<typeof api.automations.queries.get>>>

function Builder({ automationId, data }: { automationId: Id<"automations">; data: Data }) {
    const router = useRouter()
    const run = useRunAction()
    const { businessId, can } = useWorkspace()
    const options = useWorkspaceQuery(api.segments.queries.ruleOptions, can("contacts.view") ? {} : "skip")
    const updateGraph = useMutation(api.automations.mutations.updateGraph)
    const updateDetails = useMutation(api.automations.mutations.updateDetails)
    const activate = useMutation(api.automations.mutations.activate)
    const pause = useMutation(api.automations.mutations.pause)
    const archive = useMutation(api.automations.mutations.archive)
    const duplicate = useMutation(api.automations.mutations.duplicate)

    const { automation, validation, stats, activeRuns, hasUnpublishedChanges } = data
    const manage = can("automations.manage")
    const readOnly = !manage || automation.status === "archived"
    const [draft, setDraft] = useState<Graph | null>(null)
    const graph = draft ?? (automation.graph as Graph)
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [saveState, setSaveState] = useState<SaveState>("saved")
    const [tab, setTab] = useState<Tab>("build")
    const [confirm, setConfirm] = useState<"activate" | "archive" | null>(null)
    const [name, setName] = useState(automation.name)

    // Autosave: the latest draft is saved SAVE_DELAY_MS after the last edit, one save at a time.
    const pending = useRef<Graph | null>(null)
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const chain = useRef<Promise<unknown>>(Promise.resolve())
    const flush = useCallback(() => {
        if (timer.current) clearTimeout(timer.current)
        timer.current = null
        const next = pending.current
        if (!next) return chain.current
        pending.current = null
        setSaveState("saving")
        chain.current = chain.current.then(() => updateGraph({ businessId, automationId, graph: next })).then(
            () => setSaveState(pending.current ? "unsaved" : "saved"),
            error => { setSaveState("error"); toast.error(error instanceof Error ? error.message : "Your changes couldn't be saved.") },
        )
        return chain.current
    }, [businessId, automationId, updateGraph])

    const edit = useCallback((next: Graph) => {
        setDraft(next)
        pending.current = next
        setSaveState("unsaved")
        if (timer.current) clearTimeout(timer.current)
        timer.current = setTimeout(() => { void flush() }, SAVE_DELAY_MS)
    }, [flush])

    useEffect(() => {
        const warn = (event: BeforeUnloadEvent) => { if (pending.current) event.preventDefault() }
        window.addEventListener("beforeunload", warn)
        return () => { window.removeEventListener("beforeunload", warn); void flush() }
    }, [flush])

    // Checklist: structural issues from the draft as it is now, plus the server's reference checks.
    const savedStructural = useMemo(() => new Set(validateGraph(automation.graph as Graph).map(issueKey)), [automation.graph])
    const errors = useMemo(() => {
        const local = validateGraph(graph)
        const seen = new Set(local.map(issueKey))
        return [...local, ...validation.errors.filter(issue => !savedStructural.has(issueKey(issue)) && !seen.has(issueKey(issue)))]
    }, [graph, validation.errors, savedStructural])
    const issueByNode = useMemo(() => {
        const map = new Map<string, string>()
        for (const issue of errors) if (issue.nodeId && !map.has(issue.nodeId)) map.set(issue.nodeId, issue.message)
        return map
    }, [errors])

    const selected = graph.nodes.find(node => node.id === selectedId) ?? null

    function addBlock(type: BlockType) {
        if (graph.nodes.length >= MAX_NODES) return toast.error(`Use at most ${MAX_NODES} blocks.`)
        const id = newBlockId(type)
        const from = selected ?? graph.nodes.reduce<GraphNode | null>((lowest, node) => (!lowest || node.position.y > lowest.position.y ? node : lowest), null)
        const position = from ? { x: from.position.x, y: from.position.y + 140 } : { x: 0, y: 0 }
        const node: GraphNode = { id, type, position, config: structuredClone(BLOCK_DEFAULTS[type]) }
        // Connect it to the first free branch of the selected block, if there is one.
        const freeBranch = selected ? requiredBranches(selected).find(branch => !graph.edges.some(edge => edge.source === selected.id && (edge.branch ?? "default") === branch)) : undefined
        const edges = selected && freeBranch
            ? [...graph.edges, { id: `e-${selected.id}-${freeBranch}-${id}`, source: selected.id, target: id, ...(freeBranch === "default" ? {} : { branch: freeBranch }) }]
            : graph.edges
        edit({ nodes: [...graph.nodes, node], edges })
        setSelectedId(id)
    }

    function updateConfig(nodeId: string, config: Record<string, unknown>) {
        edit({ ...graph, nodes: graph.nodes.map(node => (node.id === nodeId ? { ...node, config } : node)) })
    }

    function removeBlock(nodeId: string) {
        edit({ nodes: graph.nodes.filter(node => node.id !== nodeId), edges: graph.edges.filter(edge => edge.source !== nodeId && edge.target !== nodeId) })
        setSelectedId(null)
    }

    async function saveName() {
        const trimmed = name.trim()
        if (!trimmed || trimmed === automation.name) return setName(automation.name)
        await run(() => updateDetails({ businessId, automationId, name: trimmed }))
    }

    const isLive = automation.status === "active"
    const saveLabel = { saved: "All changes saved", saving: "Saving…", unsaved: "Unsaved changes", error: "Couldn't save" }[saveState]

    return (
        <PageBody>
            <PageHeader title={automation.name} breadcrumb={<BackLink href="/dashboard/automations">Automations</BackLink>}
                description={automation.description}
                actions={<div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={automation.status} />
                    {!readOnly && <span className={cn("mr-1 inline-flex items-center gap-1.5 text-xs", saveState === "error" ? "text-destructive" : "text-muted-foreground")} aria-live="polite">
                        <span aria-hidden className={cn("size-1.5 rounded-full", saveState === "saved" ? "bg-green-500" : saveState === "error" ? "bg-destructive" : "bg-amber-500")} />
                        {saveLabel}
                    </span>}
                    {manage && automation.status !== "archived" && <Button size="md" variant="ghost" onClick={() => setConfirm("archive")}>Archive</Button>}
                    {manage && <Button size="md" variant="outline" onClick={async () => { await flush(); const id = await run(() => duplicate({ businessId, automationId })); if (id) router.push(`/dashboard/automations/${id}`) }}>Duplicate</Button>}
                    {manage && isLive && <Button size="md" variant="outline" onClick={() => run(() => pause({ businessId, automationId }))}>Pause</Button>}
                    {manage && automation.status !== "archived" && (
                        <Button size="md" disabled={errors.length > 0 || saveState === "saving" || (isLive && !hasUnpublishedChanges && saveState === "saved")}
                            onClick={async () => { await flush(); setConfirm("activate") }}>
                            {isLive ? "Publish changes" : "Activate"}
                        </Button>
                    )}
                </div>} />
            {automation.status === "archived" && <SystemBanner>This automation is archived. Duplicate it to make changes.</SystemBanner>}
            {isLive && hasUnpublishedChanges && <SystemBanner>The live version is older than this draft. Publish to use your changes for new runs; runs in progress keep their version.</SystemBanner>}
            <section aria-label="Automation results" className="@container min-w-0">
                <div className="grid gap-3 @min-[28rem]:grid-cols-2 @min-[44rem]:grid-cols-3 @min-[64rem]:grid-cols-5">
                    <StatCard label="Entered" value={stats.entered.toLocaleString()} icon={<IconUsers aria-hidden />} tint="orange" />
                    <StatCard label="In progress" value={activeRuns.toLocaleString()} icon={<IconClock aria-hidden />} tint="sky" />
                    <StatCard label="Completed" value={stats.completed.toLocaleString()} icon={<IconCircleCheck aria-hidden />} tint="slate" />
                    <StatCard label="Replies" value={stats.replies.toLocaleString()} icon={<IconMessage aria-hidden />} tint="indigo" />
                    <StatCard label="Conversions" value={stats.conversions.toLocaleString()} icon={<IconTrophy aria-hidden />} tint="green" />
                </div>
            </section>
            <div role="tablist" aria-label="Automation sections" className={tabListClassName}>
              <TabIndicator />
                {TABS.map(([key, label]) => (
                    <button key={key} role="tab" type="button" aria-selected={tab === key} onClick={() => setTab(key)} className={tabClassName}>{label}</button>
                ))}
            </div>
            {tab === "build" && (
                <>
                    <MobileSteps graph={graph} issues={issueByNode} />
                    <div className="hidden gap-4 md:grid md:grid-cols-[12rem_minmax(0,1fr)_20rem]">
                        <nav aria-label="Blocks" className="grid content-start gap-4 rounded-xl border border-edge bg-card p-2.5">
                            {PALETTE.map(group => (
                                <div key={group.group} className="grid gap-0.5">
                                    <h3 className="px-1.5 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{group.group}</h3>
                                    {group.blocks.map(type => (
                                        <Button key={type} size="sm" variant="ghost" className="h-8 justify-start gap-2 px-1.5 font-normal" disabled={readOnly} onClick={() => addBlock(type)}>
                                            <BlockIcon type={type} className="size-5 [&>svg]:size-3" />
                                            <span className="truncate">{BLOCK_LABELS[type]}</span>
                                        </Button>
                                    ))}
                                </div>
                            ))}
                            {!readOnly && <p className="rounded-lg bg-muted/60 px-2.5 py-2 text-xs text-muted-foreground">New blocks connect to the selected block. Drag between dots to connect; select and press Delete to remove.</p>}
                        </nav>
                        <div className="h-[36rem] overflow-hidden rounded-xl border border-edge bg-sidebar">
                            <FlowCanvas graph={graph} issues={issueByNode} reached={stats.nodes} selectedId={selectedId} readOnly={readOnly} onSelect={setSelectedId} onChange={edit} />
                        </div>
                        <aside className="grid content-start gap-4">
                            {selected ? (
                                <Panel title={<span className="flex items-center gap-2"><BlockIcon type={selected.type} />{BLOCK_LABELS[selected.type as BlockType] ?? selected.type}</span>}
                                    actions={!readOnly && selected.type !== "trigger" ? <Button size="sm" variant="ghost" onClick={() => removeBlock(selected.id)}>Remove</Button> : undefined}>
                                    {issueByNode.get(selected.id) && <p className="flex items-start gap-2 rounded-lg bg-destructive/6 px-3 py-2 text-sm text-destructive"><IconAlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />{issueByNode.get(selected.id)}</p>}
                                    <BlockSettings key={selected.id} node={selected} options={options} disabled={readOnly} onChange={config => updateConfig(selected.id, config)} />
                                </Panel>
                            ) : <Checklist errors={errors} warnings={validation.warnings} onSelect={setSelectedId} />}
                        </aside>
                    </div>
                </>
            )}
            {tab === "test" && <TestPanel automationId={automationId} graph={automation.graph as Graph} canManage={manage} hasErrors={errors.length > 0} />}
            {tab === "runs" && <RunsPanel automationId={automationId} graph={graph} />}
            {tab === "settings" && (
                <Panel title="Settings" description="How contacts enter this automation and when it sends.">
                    <div className="grid max-w-md gap-4">
                        <FormField id="automation-name" label="Name">
                            <Input id="automation-name" value={name} disabled={readOnly} maxLength={80} onChange={event => setName(event.target.value)} onBlur={saveName} />
                        </FormField>
                        <FormField id="automation-reentry" label="A contact can enter">
                            <select id="automation-reentry" className={selectClass} disabled={readOnly} value={automation.settings.reentry}
                                onChange={event => run(() => updateDetails({ businessId, automationId, reentry: event.target.value as Reentry }))}>
                                {REENTRY.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </FormField>
                        <label className="flex items-center gap-3 rounded-xl border border-edge bg-card p-3 text-sm">
                            <Switch checked={automation.settings.respectQuietHours} disabled={readOnly}
                                onCheckedChange={checked => run(() => updateDetails({ businessId, automationId, respectQuietHours: checked }))} />
                            Wait for business hours before sending (quiet hours)
                        </label>
                    </div>
                </Panel>
            )}
            <ConfirmDialog open={confirm === "activate"} onOpenChange={open => setConfirm(open ? "activate" : null)}
                title={isLive ? "Publish these changes?" : "Activate this automation?"}
                consequence={[
                    isLive ? "New runs will use this version. Runs in progress keep the version they started with." : "Contacts start entering as soon as the trigger happens, and messages are sent to real customers.",
                    ...validation.warnings.map(warning => `Note: ${warning.message}`),
                ].join(" ")}
                confirmLabel={isLive ? "Publish" : "Activate"}
                pendingLabel={isLive ? "Publishing…" : "Activating…"}
                onConfirm={async () => {
                    const result = await run(() => activate({ businessId, automationId }))
                    if (result) toast.success(isLive ? "Changes published" : "Automation is live")
                }} />
            <ConfirmDialog open={confirm === "archive"} onOpenChange={open => setConfirm(open ? "archive" : null)} destructive
                title="Archive this automation?" count={activeRuns || undefined}
                consequence={activeRuns ? `${activeRuns.toLocaleString()} runs in progress will stop. Archived automations can't be edited, but you can duplicate them.` : "Archived automations can't be edited, but you can duplicate them."}
                confirmLabel="Archive" pendingLabel="Archiving…"
                onConfirm={async () => { const result = await run(() => archive({ businessId, automationId })); if (result) toast.success("Archived") }} />
        </PageBody>
    )
}

/** A few block cards down the middle of the canvas, as a flow lays out before React Flow has loaded. */
function CanvasSkeleton() {
    return (
        <div aria-hidden className="flex size-full flex-col items-center justify-center bg-sidebar p-6">
            {[0, 1, 2].map(index => (
                <div key={index} className="grid justify-items-center">
                    {index > 0 && <span className="h-10 w-px bg-muted-foreground/30" />}
                    <div className="flex w-60 items-start gap-2.5 rounded-xl border border-edge bg-card p-3">
                        <Skeleton className="size-7 shrink-0 rounded-lg" />
                        <div className="min-w-0 flex-1">
                            <LineSkeleton className="text-sm leading-tight" bar={["w-24", "w-16", "w-28"][index]} />
                            <LineSkeleton className="mt-0.5 text-xs" bar="w-36" />
                        </div>
                    </div>
                </div>
            ))}
        </div>
    )
}

/** The builder's frame while the automation loads: real stat cards, tabs and block palette; the flow and its name still to come. */
function BuilderSkeleton() {
    return (
        <PageBody>
            <PageHeader title={<LineSkeleton bar="w-48" />} breadcrumb={<BackLink href="/dashboard/automations">Automations</BackLink>}
                description={<LineSkeleton bar="w-72" />}
                actions={<div aria-hidden className="flex flex-wrap items-center gap-2">
                    <Skeleton className="h-5.5 w-16 rounded-md" />
                    <Skeleton className="h-9 w-20 rounded-xl" />
                    <Skeleton className="h-9 w-24 rounded-xl" />
                    <Skeleton className="h-9 w-20 rounded-xl" />
                </div>} />
            <section aria-label="Automation results" className="@container min-w-0">
                <div className="grid gap-3 @min-[28rem]:grid-cols-2 @min-[44rem]:grid-cols-3 @min-[64rem]:grid-cols-5">
                    {([["Entered", <IconUsers key="i" aria-hidden />, "orange"], ["In progress", <IconClock key="i" aria-hidden />, "sky"], ["Completed", <IconCircleCheck key="i" aria-hidden />, "slate"],
                        ["Replies", <IconMessage key="i" aria-hidden />, "indigo"], ["Conversions", <IconTrophy key="i" aria-hidden />, "green"]] as const).map(([label, icon, tint]) => (
                        <StatCard key={label} label={label} value={<LineSkeleton bar="w-12" />} icon={icon} tint={tint} />
                    ))}
                </div>
            </section>
            <div role="tablist" aria-label="Automation sections" className={tabListClassName} inert>
                <TabIndicator />
                {TABS.map(([key, label]) => (
                    <button key={key} role="tab" type="button" aria-selected={key === "build"} className={tabClassName}>{label}</button>
                ))}
            </div>
            <div aria-hidden className="grid gap-3 md:hidden">
                <Skeleton className="h-11 rounded-xl" />
                <Skeleton className="h-64 rounded-xl" />
            </div>
            <div inert className="hidden gap-4 md:grid md:grid-cols-[12rem_minmax(0,1fr)_20rem]">
                <nav aria-label="Blocks" className="grid content-start gap-4 rounded-xl border border-edge bg-card p-2.5">
                    {PALETTE.map(group => (
                        <div key={group.group} className="grid gap-0.5">
                            <h3 className="px-1.5 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{group.group}</h3>
                            {group.blocks.map(type => (
                                <Button key={type} size="sm" variant="ghost" className="h-8 justify-start gap-2 px-1.5 font-normal">
                                    <BlockIcon type={type} className="size-5 [&>svg]:size-3" />
                                    <span className="truncate">{BLOCK_LABELS[type]}</span>
                                </Button>
                            ))}
                        </div>
                    ))}
                </nav>
                <div className="h-[36rem] overflow-hidden rounded-xl border border-edge"><CanvasSkeleton /></div>
                <aside className="grid content-start gap-4">
                    <Panel title={<LineSkeleton bar="w-36" />}>
                        <ul className="grid divide-y divide-edge">
                            {["w-52", "w-40", "w-48"].map(bar => (
                                <li key={bar} className="flex items-start gap-2 py-2 text-sm first:pt-0 last:pb-0">
                                    <Skeleton className="mt-0.5 size-4 shrink-0 rounded-full" />
                                    <LineSkeleton bar={bar} />
                                </li>
                            ))}
                        </ul>
                    </Panel>
                </aside>
            </div>
            <span role="status" className="sr-only">Loading automation…</span>
        </PageBody>
    )
}

function Checklist({ errors, warnings, onSelect }: { errors: GraphIssue[]; warnings: GraphIssue[]; onSelect: (nodeId: string) => void }) {
    return (
        <Panel title={errors.length ? "Before you activate" : "Ready to activate"} description={errors.length ? undefined : "Select a block to change its settings."}>
            {errors.length === 0 && warnings.length === 0 && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground"><IconCircleCheck aria-hidden className="size-4 text-green-600 dark:text-green-400" />Every block is set up.</p>
            )}
            {errors.length > 0 && (
                <ul className="grid divide-y divide-edge">
                    {errors.map(issue => (
                        <li key={issueKey(issue)} className="flex items-start gap-2 py-2 text-sm first:pt-0 last:pb-0">
                            <IconAlertCircle aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
                            {issue.nodeId ? <button type="button" className="text-left text-destructive underline-offset-4 hover:underline" onClick={() => onSelect(issue.nodeId!)}>{issue.message}</button> : <span className="text-destructive">{issue.message}</span>}
                        </li>
                    ))}
                </ul>
            )}
            {warnings.length > 0 && (
                <ul className="grid divide-y divide-edge">
                    {warnings.map(issue => (
                        <li key={issueKey(issue)} className="flex items-start gap-2 py-2 text-sm text-muted-foreground first:pt-0 last:pb-0">
                            <IconAlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-500" />
                            {issue.nodeId ? <button type="button" className="text-left underline-offset-4 hover:text-foreground hover:underline" onClick={() => onSelect(issue.nodeId!)}>{issue.message}</button> : issue.message}
                        </li>
                    ))}
                </ul>
            )}
        </Panel>
    )
}

/** Below the md breakpoint the flow is a read-only list of steps (§7.6). */
function MobileSteps({ graph, issues }: { graph: Graph; issues: Map<string, string> }) {
    const nodes = orderedNodes(graph)
    const names = new Map(nodes.map((node, index) => [node.id, `${index + 1}. ${BLOCK_LABELS[node.type as BlockType] ?? node.type}`]))
    return (
        <div className="grid gap-3 md:hidden">
            <SystemBanner>Open Culio on a larger screen to edit this automation.</SystemBanner>
            <ol className="grid rounded-xl border border-edge bg-sidebar bg-[radial-gradient(var(--color-border)_1px,transparent_1px)] bg-size-[16px_16px] p-3">
                {nodes.map(node => {
                    const next = graph.edges.filter(edge => edge.source === node.id)
                    return (
                        <li key={node.id} className="group/step grid justify-items-center">
                            <div className="w-full rounded-xl border border-edge bg-card p-3">
                                <div className="flex items-start gap-2.5">
                                    <BlockIcon type={node.type} className="size-7 rounded-lg" />
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-medium">{names.get(node.id)}</p>
                                        <p className="text-xs text-muted-foreground">{describeBlock(node)}</p>
                                    </div>
                                </div>
                                {issues.get(node.id) && <p className="mt-2 rounded-md bg-destructive/6 px-2 py-1 text-xs text-destructive">{issues.get(node.id)}</p>}
                                {next.length > 1 && <ul className="mt-2 grid gap-0.5 border-t border-edge pt-2 text-xs text-muted-foreground">{next.map(edge => <li key={edge.id}>{edge.branch ?? "next"} → {names.get(edge.target) ?? "removed block"}</li>)}</ul>}
                            </div>
                            <span aria-hidden className="h-4 w-px bg-border group-last/step:hidden" />
                        </li>
                    )
                })}
            </ol>
        </div>
    )
}
