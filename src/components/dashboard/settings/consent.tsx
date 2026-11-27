"use client"

import { useRef, useState } from "react"
import { useConvex, useMutation } from "convex/react"
import type { FunctionReference, FunctionArgs } from "convex/server"
import Papa from "papaparse"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { ListSkeleton, PageHeader, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { field, panel, SaveForm, selectClass, TextField, Toggle } from "./forms"

const channels = ["all", "whatsapp", "sms"] as const
type Channel = typeof channels[number]
type Status = NonNullable<FunctionArgs<typeof api.workspace.suppressions.consentAudit>["status"]>
type AuditAction = NonNullable<FunctionArgs<typeof api.workspace.suppressions.suppressionAudit>["action"]>
const statuses: Status[] = ["granted", "service_only", "unknown", "do_not_message"]
const split = (value: string) => value.split(/[\n,]/)

export function ConsentSettings() {
  const { businessId } = useWorkspace()
  const data = useWorkspaceQuery(api.workspace.settings.get, {})
  const save = useMutation(api.workspace.settings.updateConsentSettings)
  return <div className="space-y-4" key={businessId}>
    <PageHeader title="Consent and opt-out" />
    {data ? <SaveForm save={form => save({
      businessId, optOutKeywords: split(field(form, "keywords")), consentSources: split(field(form, "sources")),
      marketingRequiresExplicitConsent: form.has("marketing"), doubleOptIn: form.has("double"),
      importRequiresConsent: form.has("import"),
    })}>
      <h2 className="font-semibold">Consent preferences</h2>
      <TextField label="Opt-out keywords, separated by commas" name="keywords" required defaultValue={data.settings.consent.optOutKeywords.join(", ")} />
      <TextField label="Consent sources, separated by commas" name="sources" defaultValue={data.settings.consent.consentSources.join(", ")} />
      <Toggle label="Require explicit consent for marketing messages" name="marketing" checked={data.settings.consent.marketingRequiresExplicitConsent} />
      <Toggle label="Require double opt-in" name="double" checked={data.settings.consent.doubleOptIn} />
      <p className="text-xs text-muted-foreground">This saves your preference. Capture confirmation is pending.</p>
      <Toggle label="Require consent for contact imports" name="import" checked={data.settings.consent.importRequiresConsent} />
    </SaveForm> : <ListSkeleton label="Loading consent preferences…" />}
    <SuppressionList />
    <AuditLog />
  </div>
}

function useExport() {
  const client = useConvex()
  const run = useRunAction()
  const [busy, setBusy] = useState(false)
  async function download<Q extends FunctionReference<"query", "public">, Row>(
    query: Q, args: Omit<FunctionArgs<Q>, "paginationOpts">, columns: string[], name: string, cells: (row: Row) => unknown[],
  ) {
    setBusy(true)
    try {
      await run(async () => {
        const rows: unknown[][] = []
        let cursor: string | null = null
        for (;;) {
          const result: { page: Row[]; isDone: boolean; continueCursor: string } = await client.query(query, {
            ...args, paginationOpts: { cursor, numItems: 100 },
          } as FunctionArgs<Q>)
          rows.push(...result.page.map(cells))
          if (result.isDone) break
          cursor = result.continueCursor
        }
        const csv = Papa.unparse([columns, ...rows], { escapeFormulae: true })
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
        const link = document.createElement("a")
        link.download = name
        link.href = url
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      })
    } finally { setBusy(false) }
  }
  return { busy, download }
}

type Suppression = Awaited<ReturnType<typeof useWorkspacePaginatedQuery<typeof api.workspace.suppressions.list>>>["results"][number]

function SuppressionList() {
  const { businessId } = useWorkspace()
  const [phone, setPhone] = useState("")
  const [removing, setRemoving] = useState<Id<"suppressions">>()
  const [importing, setImporting] = useState(false)
  const upload = useRef<HTMLInputElement>(null)
  const list = useWorkspacePaginatedQuery(api.workspace.suppressions.list, { phone })
  const add = useMutation(api.workspace.suppressions.add)
  const remove = useMutation(api.workspace.suppressions.remove)
  const importBatch = useMutation(api.workspace.suppressions.importBatch)
  const run = useRunAction()
  const { busy, download } = useExport()

  async function importFile(file: File) {
    setImporting(true)
    try {
      await run(async () => {
        if (file.size > 200_000) {
          toast.error("Choose a smaller CSV (up to 200 KB).")
          return
        }
        const parsed = Papa.parse<string[]>(await file.text(), { skipEmptyLines: "greedy" })
        const first = parsed.data[0]?.[0]?.trim().toLowerCase()
        const lines = first?.startsWith("phone") ? parsed.data.slice(1) : parsed.data
        if (parsed.errors.length || !lines.length || lines.length > 1000) {
          toast.error("Use a CSV with up to 1,000 rows and phone and channel columns.")
          return
        }
        const rows = lines.map(row => ({
          phone: row[0].trim().replace(/^'(?=\+)/, ""), channel: row[1]?.trim().toLowerCase() || "all",
        }))
        const valid = rows.filter((row): row is { phone: string; channel: Channel } => channels.some(value => value === row.channel))
        let added = 0
        let skipped = rows.length - valid.length
        for (let i = 0; i < valid.length; i += 50) {
          const result = await importBatch({ businessId, rows: valid.slice(i, i + 50) })
          added += result.added
          skipped += result.skipped + result.invalid
        }
        toast.success(`${added} numbers added, ${skipped} skipped.`)
      })
    } finally {
      setImporting(false)
      if (upload.current) upload.current.value = ""
    }
  }
  return <section className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">Suppression list</h2>
      <div className="flex flex-wrap gap-2">
        <input className="hidden" type="file" accept=".csv,text/csv" ref={upload}
          onChange={event => { const file = event.target.files?.[0]; if (file) void importFile(file) }} />
        <Button variant="outline" onClick={() => upload.current?.click()} disabled={importing} loading={importing}>Import CSV</Button>
        <Button variant="outline" onClick={() => download(api.workspace.suppressions.list, { businessId, phone },
          ["phone", "channel", "reason", "created_at"], "suppression-list.csv", (row: Suppression) =>
            [row.phone, row.channel, row.reason, new Date(row.createdAt).toISOString()])} disabled={busy} loading={busy}>Export CSV</Button>
      </div>
    </div>
    <SaveForm label="Suppress number" success="Suppression list updated." save={form =>
      add({ businessId, phone: field(form, "phone"), channel: field(form, "channel") as Channel })}>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Phone number" name="phone" type="tel" required />
        <label className="grid gap-1.5 text-sm font-medium">Suppress on
          <select name="channel" className={selectClass}><option value="all">All channels</option>
            <option value="whatsapp">WhatsApp</option><option value="sms">SMS</option>
          </select>
        </label>
      </div>
    </SaveForm>
    <Input value={phone} onChange={event => setPhone(event.target.value)} placeholder="Search by phone or country-code prefix" aria-label="Search suppressed numbers" />
    <div className="divide-y rounded-md border">
      {list.status === "LoadingFirstPage" ? <ListSkeleton label="Loading suppression entries…" className="p-3" /> : !list.results.length &&
        <div className="space-y-2 p-3">
          <p role="status" className="text-sm text-muted-foreground">{phone.trim() ? "No matching suppression entries." : "No numbers are suppressed."}</p>
          {phone.trim() && <Button variant="outline" size="sm" onClick={() => setPhone("")}>Clear search</Button>}
        </div>}
      {list.results.map(row => <div key={row._id} className="space-y-2 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm">{row.phone} · {row.channel} · {row.reason}</span>
          <Button size="sm" variant="ghost" onClick={() => setRemoving(row._id)}>Remove</Button>
        </div>
        {removing === row._id && <SaveForm label="Remove suppression" success="Suppression removed." save={async form => {
          await remove({ businessId, suppressionId: row._id, reason: field(form, "reason") })
          setRemoving(undefined)
        }}>
          <TextField label="Removal reason" name="reason" required maxLength={250} />
          <p className="text-xs text-muted-foreground">Removing a suppression does not grant marketing consent.</p>
          <Button type="button" variant="ghost" onClick={() => setRemoving(undefined)}>Cancel</Button>
        </SaveForm>}
      </div>)}
    </div>
    {list.status === "CanLoadMore" && <Button variant="outline" onClick={() => list.loadMore(25)}>Load more</Button>}
  </section>
}

type ConsentEvent = Awaited<ReturnType<typeof useWorkspacePaginatedQuery<typeof api.workspace.suppressions.consentAudit>>>["results"][number]
type SuppressionEvent = Awaited<ReturnType<typeof useWorkspacePaginatedQuery<typeof api.workspace.suppressions.suppressionAudit>>>["results"][number]

function AuditLog() {
  const { businessId, business } = useWorkspace()
  const [kind, setKind] = useState<"consent" | "suppression">("consent")
  const [status, setStatus] = useState<Status>()
  const [action, setAction] = useState<AuditAction>()
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const range = { from: from ? Date.parse(from + "T00:00:00Z") : 0, to: to ? Date.parse(to + "T23:59:59.999Z") : 8.64e15 }
  const consent = useWorkspacePaginatedQuery(api.workspace.suppressions.consentAudit, kind === "consent" ? { ...range, status } : "skip")
  const suppression = useWorkspacePaginatedQuery(api.workspace.suppressions.suppressionAudit, kind === "suppression" ? { ...range, action } : "skip")
  const { busy, download } = useExport()
  const result = kind === "consent" ? consent : suppression
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: business.timezone })
  const exportLog = () => kind === "consent"
    ? download(api.workspace.suppressions.consentAudit, { businessId, ...range, status }, ["date", "phone", "from", "to", "channel", "source"],
      "consent-audit.csv", (row: ConsentEvent) => [new Date(row.at).toISOString(), row.phone, row.from, row.to, row.channel, row.source])
    : download(api.workspace.suppressions.suppressionAudit, { businessId, ...range, action }, ["date", "action", "phone", "channel", "reason"],
      "suppression-audit.csv", (row: SuppressionEvent) => [new Date(row.at).toISOString(), row.action, row.metadata?.phone, row.metadata?.channel, row.metadata?.reason])

  return <section className={panel}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">Consent audit log</h2>
      <Button variant="outline" onClick={exportLog} disabled={busy} loading={busy}>Export audit CSV</Button>
    </div>
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm">Log
        <select className={selectClass} value={kind} onChange={event => setKind(event.target.value as typeof kind)}>
          <option value="consent">Consent events</option><option value="suppression">Suppression changes</option>
        </select>
      </label>
      {kind === "consent" ? <label className="grid gap-1 text-sm">Status
        <select className={selectClass} value={status ?? ""} onChange={event => setStatus((event.target.value || undefined) as Status | undefined)}>
          <option value="">All statuses</option>{statuses.map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
        </select></label> : <label className="grid gap-1 text-sm">Action
        <select className={selectClass} value={action ?? ""} onChange={event => setAction((event.target.value || undefined) as AuditAction | undefined)}>
          <option value="">All actions</option><option value="suppression.added">Added</option><option value="suppression.removed">Removed</option>
        </select></label>}
      <TextField label="From (UTC)" type="date" value={from} onChange={event => setFrom(event.target.value)} />
      <TextField label="Through (UTC)" type="date" value={to} onChange={event => setTo(event.target.value)} />
      {(status || action || from || to) && <Button size="sm" variant="outline" onClick={() => {
        setStatus(undefined); setAction(undefined); setFrom(""); setTo("")
      }}>Clear audit filters</Button>}
    </div>
    <ul className="divide-y rounded-md border">
      {result.status === "LoadingFirstPage" ? <li><ListSkeleton label="Loading audit entries…" className="p-3" /></li> : !result.results.length &&
        <li className="p-3 text-sm text-muted-foreground"><span role="status">No matching entries.</span></li>}
      {kind === "consent" ? consent.results.map(row =>
        <li className="p-3 text-sm" key={row._id} data-defer-row={result.results.length > 25 ? true : undefined}>{date.format(row.at)} · {row.phone} · {row.to.replaceAll("_", " ")} · {row.source}</li>
      ) : suppression.results.map(row =>
        <li className="p-3 text-sm" key={row._id} data-defer-row={result.results.length > 25 ? true : undefined}>{date.format(row.at)} · {row.summary} {row.metadata?.phone} {row.metadata?.reason}</li>
      )}
    </ul>
    {result.status === "CanLoadMore" && <div><Button variant="outline" onClick={() => result.loadMore(25)}>Load more</Button></div>}
  </section>
}
