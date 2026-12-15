"use client"

import { useState } from "react"
import { IconRoute } from "@tabler/icons-react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import type { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { BLOCK_LABELS, type BlockType, type Graph } from "../../../../convex/automations/graph"
import { DataTable, EmptyState, Pill, RelativeTime, StatusBadge, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FormField, Panel } from "@/components/dashboard/messaging/form"
import { BlockIcon, describeBlock } from "./blocks"

export const END_REASONS: Record<string, string> = {
    end_of_flow: "Finished", stop_block: "Reached a stop block", opted_out: "Contact opted out", agent_replied: "A team member replied",
    stopped_by_user: "Stopped by a team member", automation_archived: "Automation archived", automation_unavailable: "Automation unavailable",
    contact_deleted: "Contact deleted", unknown_block: "Unknown block",
}
const reasonLabel = (reason?: string) => (reason ? END_REASONS[reason] ?? reason.replaceAll("_", " ") : "")
const ACTIVE = new Set(["running", "waiting_time", "waiting_reply"])

function stepLabel(graph: Graph, nodeId: string) {
    const node = graph.nodes.find(item => item.id === nodeId)
    return node ? BLOCK_LABELS[node.type as BlockType] ?? node.type : "Removed block"
}

/** §7.6 testing: a dry run that sends nothing, and a real test run to the member's own phone. */
export function TestPanel({ automationId, graph, canManage, hasErrors }: { automationId: Id<"automations">; graph: Graph; canManage: boolean; hasErrors: boolean }) {
    const run = useRunAction()
    const { businessId } = useWorkspace()
    const [answers, setAnswers] = useState<Record<string, string>>({})
    const [phone, setPhone] = useState("")
    const [testRunId, setTestRunId] = useState<Id<"automationRuns"> | null>(null)
    const questions = graph.nodes.filter(node => node.type === "ask_question")
    const answered = Object.fromEntries(Object.entries(answers).filter(([, value]) => value.trim() !== ""))
    const simulation = useWorkspaceQuery(api.automations.queries.simulate, { automationId, answers: answered })
    const detail = useWorkspaceQuery(api.automations.queries.runDetail, testRunId ? { runId: testRunId } : "skip")
    const testRun = useMutation(api.automations.mutations.testRun)

    return (
        <div className="grid items-start gap-5 lg:grid-cols-2">
            <Panel title="Dry run" description="Follows the saved draft with sample details. Nothing is sent.">
                {questions.length > 0 && (
                    <div className="grid gap-3">
                        {questions.map(node => (
                            <FormField key={node.id} id={`answer-${node.id}`} label={`Reply to “${describeBlock(node)}”`} hint="Leave empty to test what happens when there's no reply.">
                                <Input id={`answer-${node.id}`} value={answers[node.id] ?? ""} onChange={event => setAnswers(current => ({ ...current, [node.id]: event.target.value }))} />
                            </FormField>
                        ))}
                    </div>
                )}
                {!simulation ? <p className="text-sm text-muted-foreground">Loading…</p> : (
                    <ol className="grid">
                        {simulation.path.map((step, index) => (
                            <li key={`${step.nodeId}-${index}`} className="group/step relative flex gap-3 pb-3 text-sm last:pb-0">
                                <span aria-hidden className="absolute top-8 bottom-0 left-3.5 w-px bg-border group-last/step:hidden" />
                                <BlockIcon type={step.type} className="size-7 rounded-lg" />
                                <div className="min-w-0 flex-1 rounded-lg bg-muted/45 px-3 py-2">
                                    <div className="flex flex-wrap justify-between gap-x-2"><span className="font-medium">{index + 1}. {BLOCK_LABELS[step.type as BlockType] ?? step.type}</span><span className="text-xs text-muted-foreground">{step.outcome}</span></div>
                                    {step.message && <p className="mt-1 text-xs whitespace-pre-wrap text-muted-foreground">{step.message}</p>}
                                </div>
                            </li>
                        ))}
                    </ol>
                )}
            </Panel>
            <Panel title="Send a test to my phone" description="Runs the saved draft for your number. Waits are shortened to 5 seconds and nothing counts in the stats.">
                {canManage ? (
                    <form className="flex flex-wrap items-end gap-3" onSubmit={async event => {
                        event.preventDefault()
                        const id = await run(() => testRun({ businessId, automationId, phone }))
                        if (id) { setTestRunId(id); toast.success("Test started") }
                    }}>
                        <FormField id="test-phone" label="Your phone number" className="min-w-56 flex-1"><Input id="test-phone" type="tel" value={phone} onChange={event => setPhone(event.target.value)} placeholder="+233 20 000 0000" /></FormField>
                        <Button size="md" type="submit" disabled={!phone.trim() || hasErrors}>Send test</Button>
                    </form>
                ) : <p className="text-sm text-muted-foreground">You need permission to manage automations to send tests.</p>}
                {hasErrors && canManage && <p className="text-xs text-muted-foreground">Fix the checklist items first.</p>}
                {detail && (
                    <div className="grid overflow-hidden rounded-xl border border-edge">
                        <ol className="flex overflow-x-auto px-4 pt-4 pb-3">
                            {detail.steps.map((step, index) => (
                                <li key={step._id} className="group/run flex min-w-28 flex-1 flex-col gap-1 pr-2 text-sm">
                                    <span aria-hidden className="mb-1.5 flex items-center">
                                        <span className={index === detail.steps.length - 1 ? "size-4 shrink-0 rounded-full border-2 border-primary bg-card" : "size-4 shrink-0 rounded-full border-2 border-muted-foreground/30 bg-card"} />
                                        <span className="ml-2 h-px flex-1 bg-border group-last/run:hidden" />
                                    </span>
                                    <span className="font-medium">{stepLabel(graph, step.nodeId)}</span>
                                    <span className="text-xs text-muted-foreground">{step.detail ?? step.outcome}</span>
                                </li>
                            ))}
                        </ol>
                        <p className="flex flex-wrap items-center gap-2 border-t border-edge bg-muted/35 px-4 py-2.5 text-sm">
                            <span className="font-medium">Outcome</span>
                            <span className="text-muted-foreground">{reasonLabel(detail.run.endReason)}</span>
                            <span className="ml-auto"><StatusBadge status={detail.run.status} /></span>
                        </p>
                    </div>
                )}
            </Panel>
        </div>
    )
}

/** Runs in progress and finished, newest first; members who work the Inbox can stop a run. */
export function RunsPanel({ automationId, graph }: { automationId: Id<"automations">; graph: Graph }) {
    const run = useRunAction()
    const { businessId, can } = useWorkspace()
    const { results, status, loadMore } = useWorkspacePaginatedQuery(api.automations.queries.runs, { automationId }, 25)
    const stopRun = useMutation(api.automations.mutations.stopRun)
    return (
        <DataTable rows={results} getRowId={row => row._id} loading={status === "LoadingFirstPage"}
            loadMore={status === "CanLoadMore" ? () => loadMore(25) : undefined} loadingMore={status === "LoadingMore"}
            empty={<EmptyState icon={<IconRoute aria-hidden />} title="No runs yet" body="Runs appear here when contacts enter this automation." />}
            columns={[
                { id: "contact", header: "Contact", accessorFn: row => row.contactName, cell: ({ row }) => <span className="inline-flex items-center gap-2 font-medium">{row.original.contactName}{row.original.isTest && <Pill>Test</Pill>}</span> },
                { id: "status", header: "Status", accessorFn: row => row.status, meta: { skeleton: "pill" }, cell: ({ row }) => <StatusBadge status={row.original.status} /> },
                { id: "step", header: "Step", accessorFn: row => row.currentNodeId, cell: ({ row }) => <span className="text-muted-foreground">{ACTIVE.has(row.original.status) ? stepLabel(graph, row.original.currentNodeId) : reasonLabel(row.original.endReason)}</span> },
                { id: "started", header: "Started", accessorFn: row => row.startedAt, cell: ({ row }) => <span className="text-muted-foreground"><RelativeTime at={row.original.startedAt} /></span> },
                { id: "actions", header: "", cell: ({ row }) => ACTIVE.has(row.original.status) && can("inbox.manage")
                    ? <Button size="sm" variant="ghost" onClick={async () => { const done = await run(() => stopRun({ businessId, runId: row.original._id })); if (done !== undefined) toast.success("Run stopped") }}>Stop</Button> : null },
            ]} />
    )
}
