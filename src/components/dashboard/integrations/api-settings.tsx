"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { useState } from "react"
import { IconKey, IconPlus } from "@tabler/icons-react"
import { useAction, useMutation } from "convex/react"
import { toast } from "sonner"
import type { Id } from "../../../../convex/_generated/dataModel"
import { api } from "../../../../convex/_generated/api"
import { ButtonSkeleton, ConfirmDialog, DataTable, EmptyState, PageBody, PageHeader, RelativeTime, StatusBadge, useRunAction, useUpgradeGate, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { StackedInput } from "@/components/ui/stacked-input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Panel } from "@/components/dashboard/messaging/form"
import { CodeBlock, CodeBlockSkeleton, SCOPE_LABELS, SecretDialog } from "./shared"
import { WebhooksPanel } from "./webhooks-panel"

function examples(baseUrl: string) {
    return [
        { label: "Create or update a contact (contacts:write)", code: `curl -X POST ${baseUrl}/contacts \\
  -H "Authorization: Bearer $CULIO_API_KEY" -H "Content-Type: application/json" \\
  -d '{"phone":"+233241234567","firstName":"Ama","email":"ama@example.com","tags":["VIP"],"consent":true}'` },
        { label: "Send a message (messages:write)", code: `curl -X POST ${baseUrl}/messages \\
  -H "Authorization: Bearer $CULIO_API_KEY" -H "Content-Type: application/json" \\
  -d '{"to":"+233241234567","channel":"auto","purpose":"service","body":"Hi {{first_name}}, your order is ready."}'

# Or an approved template: {"to":"…","templateId":"…","variables":{"first_name":"Ama"},"purpose":"marketing"}
# Consent, opt-outs, quiet hours, the WhatsApp 24-hour window and SMS credits all apply.` },
        { label: "Enrol contacts in an active automation (messages:write)", code: `curl -X POST ${baseUrl}/automations/<automationId>/enrol \\
  -H "Authorization: Bearer $CULIO_API_KEY" -H "Content-Type: application/json" \\
  -d '{"phones":["+233241234567"]}'` },
        { label: "Read events (events:read)", code: `curl "${baseUrl}/events?since=0&limit=50&type=enquiry.created" \\
  -H "Authorization: Bearer $CULIO_API_KEY"

# Returns {"data":[…],"next":<timestamp>}: pass "next" as "since" to get the next page.` },
    ]
}

/** `/dashboard/settings/api` (§7.10, §7.11 API section): API keys, the API reference and webhooks. */
export function ApiSettings() {
    const run = useRunAction()
    const upgrade = useUpgradeGate()
    const { businessId, can } = useWorkspace()
    const manage = can("integrations.manage")
    const data = useWorkspaceQuery(api.integrations.queries.apiSettings, manage ? {} : "skip")
    const createKey = useAction(api.integrations.actions.createApiKey)
    const revoke = useMutation(api.integrations.mutations.revokeApiKey)
    const [creating, setCreating] = useState(false)
    const [secret, setSecret] = useState<string | null>(null)
    const [revoking, setRevoking] = useState<{ _id: Id<"apiKeys">; name: string } | null>(null)

    if (!manage) return <PageBody><PageHeader title="API and webhooks" /><EmptyState title="Ask an owner or admin" body="Only owners and admins can manage API keys and webhooks." /></PageBody>

    return (
        <PageBody>
            <PageHeader title="API and webhooks" description="Connect Culio to your own systems: create contacts, send messages and receive events."
                actions={!data ? <ButtonSkeleton className="w-36" /> : <Button size="md" disabled={data.locked} onClick={() => setCreating(true)}><IconPlus aria-hidden />Create API key</Button>} />
            {data?.locked && <EmptyState title="The API is on the Pro plan" body="Upgrade to create API keys and webhooks. Existing keys stop working while the plan doesn't include the API."
                actions={<Button size="md" onClick={() => upgrade({ message: "The API and webhooks require a different plan." })}>Upgrade</Button>} />}
            <section aria-labelledby="api-keys" className="grid gap-3">
                <div>
                    <h2 id="api-keys" className="text-base font-medium tracking-tight">API keys</h2>
                    <p className="mt-0.5 text-sm text-muted-foreground">Keys are shown once when you create them. Revoked keys stop working immediately.</p>
                </div>
                <DataTable rows={data?.keys ?? []} getRowId={row => row._id} loading={!data} loadingRows={3}
                    empty={<EmptyState icon={<IconKey aria-hidden />} title="No API keys yet" body="Create a key for each tool that connects to Culio, so you can revoke one without affecting the others." />}
                    columns={[
                        { id: "name", header: "Name", accessorFn: row => row.name, cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
                        { id: "key", header: "Key", accessorFn: row => row.prefix, cell: ({ row }) => <code className="rounded-md bg-muted/70 px-1.5 py-0.5 font-mono text-xs">{row.original.prefix}…</code> },
                        { id: "scopes", header: "Can", accessorFn: row => row.scopes.join(", "), cell: ({ row }) => <span className="flex flex-wrap gap-1">{row.original.scopes.map(scope => <code key={scope} className="rounded-md bg-muted/70 px-1.5 py-0.5 font-mono text-xs text-muted-foreground">{scope}</code>)}</span> },
                        { id: "used", header: "Last used", accessorFn: row => row.lastUsedAt ?? 0, cell: ({ row }) => <span className="text-muted-foreground">{row.original.lastUsedAt ? <RelativeTime at={row.original.lastUsedAt} /> : "Never"}</span> },
                        { id: "status", header: "Status", accessorFn: row => (row.revokedAt ? "revoked" : "active"), meta: { skeleton: "pill" }, cell: ({ row }) => <StatusBadge status={row.original.revokedAt ? "revoked" : "active"} /> },
                        { id: "actions", header: "", cell: ({ row }) => row.original.revokedAt ? null : <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setRevoking(row.original)}>Revoke</Button> },
                    ]} />
            </section>
            <Panel title="API reference" description="Send the key as a Bearer token. Each key can make 60 requests a minute. Errors return JSON: {&quot;error&quot;:{&quot;code&quot;,&quot;message&quot;}}.">
                {!data ? (
                    <div className="grid gap-4">
                        <CodeBlockSkeleton label="Base URL" lines={1} />
                        {examples("").map(example => <CodeBlockSkeleton key={example.label} label={example.label} lines={example.code.split("\n").length} />)}
                    </div>
                ) : data.baseUrl ? (
                    <div className="grid gap-4">
                        <CodeBlock label="Base URL" code={data.baseUrl} />
                        {examples(data.baseUrl).map(example => <CodeBlock key={example.label} label={example.label} code={example.code} />)}
                    </div>
                ) : <p className="text-sm text-muted-foreground">The API address isn&apos;t available on this server yet.</p>}
            </Panel>
            <WebhooksPanel endpoints={data?.endpoints} events={data?.events ?? []} locked={data?.locked ?? true} />
            {data && <CreateKeyDialog open={creating} onOpenChange={setCreating} scopes={data.scopes} onCreate={async (name, scopes) => {
                const result = await run(() => createKey({ businessId, name, scopes }))
                if (result) { setCreating(false); setSecret(result.key) }
            }} />}
            <SecretDialog secret={secret} onClose={() => setSecret(null)} title="Your new API key" description="Use it as: Authorization: Bearer <key>" />
            <ConfirmDialog open={revoking !== null} onOpenChange={open => { if (!open) setRevoking(null) }} destructive title={`Revoke “${revoking?.name ?? ""}”?`}
                consequence="Anything using this key stops working immediately. This can't be undone." confirmLabel="Revoke key" pendingLabel="Revoking…"
                onConfirm={async () => { if (!revoking) return; const done = await run(() => revoke({ businessId, keyId: revoking._id })); if (done !== undefined) toast.success("Key revoked") }} />
        </PageBody>
    )
}

function CreateKeyDialog({ open, onOpenChange, scopes, onCreate }: { open: boolean; onOpenChange: (open: boolean) => void; scopes: readonly string[]; onCreate: (name: string, scopes: string[]) => Promise<void> }) {
    const [name, setName] = useState("")
    const [chosen, setChosen] = useState<string[]>(["contacts:write"])
    const [pending, setPending] = useState(false)
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
              className="sm:max-w-lg"
              render={<form onSubmit={async event => { event.preventDefault(); setPending(true); await onCreate(name, chosen); setPending(false) }} />}
              footer={
                <DialogFooter>
                    <Button size="md" type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button size="md" type="submit" loading={pending} loadingText="Creating…" disabled={!name.trim() || chosen.length === 0}>Create key</Button>
                </DialogFooter>
              }
            >
                <DialogTitle>Create an API key</DialogTitle>
                <DialogDescription>Give each tool its own key and only the permissions it needs.</DialogDescription>
                <div className="grid gap-4">
                    <StackedInput id="key-name" label="Name" required maxLength={60} value={name} onChange={event => setName(event.target.value)} placeholder="Zapier" />
                    <fieldset className="grid gap-2">
                        <legend className="mb-2 text-sm text-muted-foreground">Permissions</legend>
                        {scopes.map(scope => (
                            <label key={scope} className="flex cursor-pointer items-center gap-3 rounded-xl border border-edge bg-card p-3 text-sm has-[[data-checked]]:border-primary/40 has-[[data-checked]]:bg-primary/5">
                                <Checkbox checked={chosen.includes(scope)} onCheckedChange={checked => setChosen(current => checked ? [...current, scope] : current.filter(item => item !== scope))} />
                                <span className="grid min-w-0 gap-0.5">
                                    <span className="font-medium">{SCOPE_LABELS[scope] ?? scope}</span>
                                    <code className="font-mono text-xs text-muted-foreground">{scope}</code>
                                </span>
                            </label>
                        ))}
                    </fieldset>
                </div>
            </DialogContent>
        </Dialog>
    )
}
