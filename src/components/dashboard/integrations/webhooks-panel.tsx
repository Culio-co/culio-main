"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { useState } from "react"
import { IconChevronDown, IconPlus, IconWebhook } from "@tabler/icons-react"
import { useAction, useMutation } from "convex/react"
import { toast } from "sonner"
import type { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { ButtonSkeleton, ConfirmDialog, DataTable, EmptyState, LineSkeleton, RelativeTime, RowsSkeleton, StatusBadge, useRunAction, useWorkspace, useWorkspacePaginatedQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { StackedInput } from "@/components/ui/stacked-input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Panel } from "@/components/dashboard/messaging/form"
import { CodeBlock, EVENT_LABELS, SecretDialog } from "./shared"

type Endpoint = { _id: Id<"webhookEndpoints">; url: string; events: string[]; status: string; failureCount: number; lastDeliveryAt?: number; createdAt: number }

const VERIFY_RECIPE = `// Node.js: verify a Culio webhook before trusting it.
const crypto = require("node:crypto")

function verifyCulioWebhook(rawBody, headers, secret) {
  const timestamp = headers["x-culio-timestamp"]
  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(timestamp + "." + rawBody).digest("hex")
  const received = headers["x-culio-signature"] || ""
  const fresh = Math.abs(Date.now() / 1000 - Number(timestamp)) < 300 // reject replays older than 5 minutes
  return fresh && received.length === expected.length && crypto.timingSafeEqual(Buffer.from(received), Buffer.from(expected))
}`

/** Outbound webhooks (§7.10): endpoints, signing secrets, test events and the delivery log. */
/** Without `endpoints` (still loading) it draws two endpoint rows in their loaded shape. */
export function WebhooksPanel({ endpoints, events, locked }: { endpoints: Endpoint[] | undefined; events: readonly string[]; locked: boolean }) {
    const run = useRunAction()
    const { businessId } = useWorkspace()
    const create = useAction(api.integrations.actions.createWebhookEndpoint)
    const rotate = useAction(api.integrations.actions.rotateWebhookSecret)
    const setStatus = useMutation(api.integrations.mutations.setWebhookStatus)
    const remove = useMutation(api.integrations.mutations.deleteWebhookEndpoint)
    const sendTest = useMutation(api.integrations.mutations.sendTestEvent)
    const [adding, setAdding] = useState(false)
    const [secret, setSecret] = useState<string | null>(null)
    const [confirm, setConfirm] = useState<{ kind: "rotate" | "delete"; endpoint: Endpoint } | null>(null)
    const [logFor, setLogFor] = useState<Id<"webhookEndpoints"> | null>(null)

    return (
        <Panel title="Outbound webhooks" description="Culio posts a signed JSON event to your URL, for example a Zapier “Catch Hook”. Failed deliveries are retried 5 times."
            actions={!endpoints ? <ButtonSkeleton size="sm" className="w-28" /> : <Button variant="outline" size="sm" disabled={locked} onClick={() => setAdding(true)}><IconPlus aria-hidden />Add endpoint</Button>}>
            {!endpoints ? (
                <ul className="grid divide-y divide-edge">
                    <RowsSkeleton label="Loading webhooks…" as="li" rows={2} className="grid gap-2 py-4 first:pt-0 last:pb-0">
                        {index => <>
                            <div aria-hidden className="flex flex-wrap items-center justify-between gap-2">
                                <LineSkeleton className="font-mono text-sm" bar={index ? "w-56" : "w-72"} />
                                <Skeleton className="h-5.5 w-16 rounded-md" />
                            </div>
                            <LineSkeleton className="text-xs" bar="w-64" />
                            <div aria-hidden className="flex flex-wrap gap-1.5">
                                {["w-20", "w-16", "w-20", "w-24", "w-16"].map((width, key) => <ButtonSkeleton key={key} size="sm" className={width} />)}
                            </div>
                        </>}
                    </RowsSkeleton>
                </ul>
            ) : endpoints.length === 0 ? <EmptyState className="border-dashed py-8" icon={<IconWebhook aria-hidden />} title="No endpoints yet" body="Add a URL to send new leads, replies and conversions to your other tools." /> : (
                <ul className="grid divide-y divide-edge">
                    {endpoints.map(endpoint => (
                        <li key={endpoint._id} className="grid gap-2 py-4 first:pt-0 last:pb-0">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="min-w-0 font-mono text-sm font-medium break-all">{endpoint.url}</span>
                                <StatusBadge status={endpoint.status} />
                            </div>
                            <p className="text-xs text-muted-foreground">
                                {endpoint.events.map(event => EVENT_LABELS[event] ?? event).join(" · ")}
                                {endpoint.lastDeliveryAt ? <> · last delivered <RelativeTime at={endpoint.lastDeliveryAt} /></> : null}
                                {endpoint.failureCount > 0 && ` · ${endpoint.failureCount} failed in a row`}
                            </p>
                            {endpoint.status === "paused" && <p className="w-fit rounded-md bg-destructive/6 px-2 py-1 text-xs text-destructive">Paused. Nothing is sent until you resume it.</p>}
                            <div className="flex flex-wrap gap-1.5">
                                <Button size="sm" variant="outline" disabled={locked || endpoint.status === "paused"} onClick={async () => { const id = await run(() => sendTest({ businessId, endpointId: endpoint._id })); if (id) { toast.success("Test event sent"); setLogFor(endpoint._id) } }}>Send test</Button>
                                <Button size="sm" variant="outline" disabled={locked && endpoint.status === "paused"} onClick={() => run(() => setStatus({ businessId, endpointId: endpoint._id, paused: endpoint.status !== "paused" }))}>{endpoint.status === "paused" ? "Resume" : "Pause"}</Button>
                                <Button size="sm" variant="ghost" onClick={() => setLogFor(logFor === endpoint._id ? null : endpoint._id)}>{logFor === endpoint._id ? "Hide deliveries" : "Deliveries"}</Button>
                                <Button size="sm" variant="ghost" disabled={locked} onClick={() => setConfirm({ kind: "rotate", endpoint })}>New secret</Button>
                                <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirm({ kind: "delete", endpoint })}>Delete</Button>
                            </div>
                            {logFor === endpoint._id && <DeliveryLog endpointId={endpoint._id} />}
                        </li>
                    ))}
                </ul>
            )}
            <details className="group/verify text-sm">
                <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-edge bg-card px-2.5 text-sm font-medium hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
                    How to verify signatures <IconChevronDown aria-hidden className="size-4 text-muted-foreground transition-transform group-open/verify:rotate-180" />
                </summary>
                <div className="mt-3 grid gap-3">
                    <p className="text-muted-foreground">Each request has <code>X-Culio-Event</code>, <code>X-Culio-Delivery</code>, <code>X-Culio-Timestamp</code> (Unix seconds) and <code>X-Culio-Signature: sha256=&lt;hex&gt;</code>, the HMAC-SHA256 of <code>timestamp + &quot;.&quot; + raw body</code> with your endpoint&apos;s secret.</p>
                    <CodeBlock code={VERIFY_RECIPE} />
                </div>
            </details>
            <AddEndpointDialog open={adding} onOpenChange={setAdding} events={events} onCreate={async (url, chosen) => {
                const result = await run(() => create({ businessId, url, events: chosen }))
                if (result) { setAdding(false); setSecret(result.secret) }
            }} />
            <SecretDialog secret={secret} onClose={() => setSecret(null)} title="Your signing secret" description="Use it to check that requests really come from Culio." />
            <ConfirmDialog open={confirm?.kind === "rotate"} onOpenChange={open => { if (!open) setConfirm(null) }} title="Issue a new signing secret?"
                consequence="The current secret stops working straight away. Update it in your receiving tool." confirmLabel="Issue new secret" pendingLabel="Issuing…"
                onConfirm={async () => { if (!confirm) return; const result = await run(() => rotate({ businessId, endpointId: confirm.endpoint._id })); if (result) setSecret(result.secret) }} />
            <ConfirmDialog open={confirm?.kind === "delete"} onOpenChange={open => { if (!open) setConfirm(null) }} destructive title="Delete this endpoint?"
                consequence="Culio stops sending events to it, and its delivery log is deleted." confirmLabel="Delete" pendingLabel="Deleting…"
                onConfirm={async () => { if (!confirm) return; const done = await run(() => remove({ businessId, endpointId: confirm.endpoint._id })); if (done !== undefined) toast.success("Endpoint deleted") }} />
        </Panel>
    )
}

function AddEndpointDialog({ open, onOpenChange, events, onCreate }: { open: boolean; onOpenChange: (open: boolean) => void; events: readonly string[]; onCreate: (url: string, events: string[]) => Promise<void> }) {
    const [url, setUrl] = useState("")
    const [chosen, setChosen] = useState<string[]>(["enquiry.created"])
    const [pending, setPending] = useState(false)
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
              className="sm:max-w-lg"
              render={<form onSubmit={async event => { event.preventDefault(); setPending(true); await onCreate(url, chosen); setPending(false) }} />}
              footer={
                <DialogFooter>
                    <Button size="md" type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button size="md" type="submit" loading={pending} loadingText="Adding…" disabled={!url.trim() || chosen.length === 0}>Add endpoint</Button>
                </DialogFooter>
              }
            >
                <DialogTitle>Add a webhook endpoint</DialogTitle>
                <DialogDescription>Culio sends a POST request with JSON to this URL for each event you choose.</DialogDescription>
                <div className="grid gap-4">
                    <div className="grid gap-1.5">
                        <StackedInput id="webhook-url" label="URL" type="url" required value={url} onChange={event => setUrl(event.target.value)} placeholder="https://hooks.zapier.com/hooks/catch/…" aria-describedby="webhook-url-hint" />
                        <p id="webhook-url-hint" className="px-1 text-xs text-muted-foreground">Must start with https://</p>
                    </div>
                    <fieldset className="grid gap-2 sm:grid-cols-2">
                        <legend className="mb-2 text-sm text-muted-foreground">Events</legend>
                        {events.map(name => (
                            <label key={name} className="flex cursor-pointer items-center gap-3 rounded-xl border border-edge bg-card p-3 text-sm has-[[data-checked]]:border-primary/40 has-[[data-checked]]:bg-primary/5">
                                <Checkbox checked={chosen.includes(name)} onCheckedChange={checked => setChosen(current => checked ? [...current, name] : current.filter(item => item !== name))} />
                                <span className="grid min-w-0 gap-0.5">
                                    <span className="font-medium">{EVENT_LABELS[name] ?? name}</span>
                                    <span className="truncate font-mono text-xs text-muted-foreground">{name}</span>
                                </span>
                            </label>
                        ))}
                    </fieldset>
                </div>
            </DialogContent>
        </Dialog>
    )
}

function DeliveryLog({ endpointId }: { endpointId: Id<"webhookEndpoints"> }) {
    const { results, status, loadMore } = useWorkspacePaginatedQuery(api.integrations.queries.deliveries, { endpointId }, 10)
    return (
        <DataTable rows={results} getRowId={row => row._id} loading={status === "LoadingFirstPage"} loadingRows={3}
            loadMore={status === "CanLoadMore" ? () => loadMore(10) : undefined} loadingMore={status === "LoadingMore"}
            empty={<p className="rounded-lg bg-muted/50 px-3 py-2.5 text-sm text-muted-foreground">No deliveries yet.</p>}
            columns={[
                { id: "event", header: "Event", accessorFn: row => row.event, cell: ({ row }) => EVENT_LABELS[row.original.event] ?? row.original.event },
                { id: "status", header: "Status", accessorFn: row => row.status, meta: { skeleton: "pill" }, cell: ({ row }) => <StatusBadge status={row.original.status} /> },
                { id: "response", header: "Response", accessorFn: row => row.responseStatus ?? 0, cell: ({ row }) => <span className="font-mono text-xs">{row.original.responseStatus ?? (row.original.attempts ? "No response" : "—")}</span> },
                { id: "attempts", header: "Attempts", accessorFn: row => row.attempts },
                { id: "at", header: "Created", accessorFn: row => row.createdAt, cell: ({ row }) => <span className="text-muted-foreground"><RelativeTime at={row.original.createdAt} /></span> },
                { id: "payload", header: "", cell: ({ row }) => <details><summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">Payload</summary><pre className="mt-1.5 max-h-64 max-w-md overflow-auto rounded-lg border border-edge bg-muted/40 p-2.5 font-mono text-xs">{JSON.stringify(JSON.parse(row.original.payload), null, 2)}</pre></details> },
            ]} />
    )
}
