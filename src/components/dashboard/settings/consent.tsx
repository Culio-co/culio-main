"use client"

import { useRef, useState } from "react"
import { useConvex, useMutation } from "convex/react"
import type { FunctionReference, FunctionArgs } from "convex/server"
import Papa from "papaparse"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { LineSkeleton, PageBody, PageHeader, RowsSkeleton, SearchField, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { field, FormSection, panel, PanelHeading, rowList, SaveForm, selectClass, TextField, Toggle } from "./forms"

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
  return <PageBody key={businessId}>
    <PageHeader title="Consent and opt-out" description="Control who can receive marketing and keep a record of every change." />
    {/* Until the values arrive, the same form shows with bars in place of its controls. */}
    <SaveForm key={String(!data)} title="Consent preferences" loading={!data} save={form => save({
      businessId, optOutKeywords: split(field(form, "keywords")), consentSources: split(field(form, "sources")),
      marketingRequiresExplicitConsent: form.has("marketing"), doubleOptIn: form.has("double"),
      importRequiresConsent: form.has("import"),
    })}>
      <FormSection title="Keywords and sources" description="Replies with an opt-out keyword stop marketing messages.">
        <TextField label="Opt-out keywords, separated by commas" name="keywords" required defaultValue={data?.settings.consent.optOutKeywords.join(", ")} />
        <TextField label="Consent sources, separated by commas" name="sources" defaultValue={data?.settings.consent.consentSources.join(", ")} />
      </FormSection>
      <FormSection title="Rules" description="When Culio should ask for permission first.">
        <div className={rowList}>
          <Toggle label="Require explicit consent for marketing messages" name="marketing" checked={!!data?.settings.consent.marketingRequiresExplicitConsent} />
          <Toggle label="Require double opt-in" name="double" checked={!!data?.settings.consent.doubleOptIn}
            description="This saves your preference. Capture confirmation is pending." />
          <Toggle label="Require consent for contact imports" name="import" checked={!!data?.settings.consent.importRequiresConsent} />
        </div>
      </FormSection>
    </SaveForm>
    <SuppressionList />
    <AuditLog />
  </PageBody>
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
  return <section className={panel}>
    <PanelHeading title="Suppression list" description="Numbers on this list never receive messages on the chosen channel."
      actions={<>
        <input className="hidden" type="file" accept=".csv,text/csv" ref={upload}
          onChange={event => { const file = event.target.files?.[0]; if (file) void importFile(file) }} />
        <Button size="md" variant="outline" onClick={() => upload.current?.click()} disabled={importing} loading={importing} loadingText="Importing…">Import CSV</Button>
        <Button size="md" variant="outline" onClick={() => download(api.workspace.suppressions.list, { businessId, phone },
          ["phone", "channel", "reason", "created_at"], "suppression-list.csv", (row: Suppression) =>
            [row.phone, row.channel, row.reason, new Date(row.createdAt).toISOString()])} disabled={busy} loading={busy} loadingText="Exporting…">Export CSV</Button>
      </>} />
    <SaveForm label="Suppress number" pendingLabel="Suppressing…" success="Suppression list updated." save={form =>
      add({ businessId, phone: field(form, "phone"), channel: field(form, "channel") as Channel })}>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Phone number" name="phone" type="tel" required />
        <label className="grid gap-1.5 text-sm font-medium">Suppress on
          <select name="channel" className={cn(selectClass, "font-normal")}><option value="all">All channels</option>
            <option value="whatsapp">WhatsApp</option><option value="sms">SMS</option>
          </select>
        </label>
      </div>
    </SaveForm>
    <SearchField label="Search suppressed numbers" value={phone} onChange={event => setPhone(event.target.value)}
      placeholder="Search by phone or country-code prefix" className="sm:max-w-sm" />
    <div className={rowList}>
      {list.status === "LoadingFirstPage" ? <RowsSkeleton label="Loading suppression entries…" className="flex items-center justify-between gap-2 px-3.5 py-3">
        {row => <>
          <span className="grid"><LineSkeleton className="text-sm" bar={row % 2 ? "w-24" : "w-28"} /><LineSkeleton className="text-xs" bar="w-36" /></span>
          <Skeleton className="h-7 w-16 rounded-lg" />
        </>}
      </RowsSkeleton> : !list.results.length &&
        <div className="grid justify-items-start gap-2 p-4">
          <p role="status" className="text-sm text-muted-foreground">{phone.trim() ? "No matching suppression entries." : "No numbers are suppressed."}</p>
          {phone.trim() && <Button variant="outline" size="sm" onClick={() => setPhone("")}>Clear search</Button>}
        </div>}
      {list.results.map(row => <div key={row._id} className="grid gap-3 px-3.5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="grid min-w-0">
            <span className="text-sm font-medium tabular-nums">{row.phone}</span>
            <span className="text-xs text-muted-foreground"><span className="capitalize">{row.channel}</span> · {row.reason}</span>
          </span>
          <Button size="sm" variant="ghost" onClick={() => setRemoving(row._id)}>Remove</Button>
        </div>
        {removing === row._id && <SaveForm label="Remove suppression" pendingLabel="Removing…" success="Suppression removed." save={async form => {
          await remove({ businessId, suppressionId: row._id, reason: field(form, "reason") })
          setRemoving(undefined)
        }}>
          <TextField label="Removal reason" name="reason" required maxLength={250} />
          <p className="text-xs text-muted-foreground">Removing a suppression does not grant marketing consent.</p>
          <Button size="md" type="button" variant="ghost" onClick={() => setRemoving(undefined)}>Cancel</Button>
        </SaveForm>}
      </div>)}
    </div>
    {list.status === "CanLoadMore" && <div><Button size="md" variant="outline" onClick={() => list.loadMore(25)}>Load more</Button></div>}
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
    <PanelHeading title="Consent audit log" description="Every consent and suppression change, newest first."
      actions={<Button size="md" variant="outline" onClick={exportLog} disabled={busy} loading={busy} loadingText="Exporting…">Export audit CSV</Button>} />
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1.5 text-sm font-medium">Log
        <select className={cn(selectClass, "font-normal")} value={kind} onChange={event => setKind(event.target.value as typeof kind)}>
          <option value="consent">Consent events</option><option value="suppression">Suppression changes</option>
        </select>
      </label>
      {kind === "consent" ? <label className="grid gap-1.5 text-sm font-medium">Status
        <select className={cn(selectClass, "font-normal")} value={status ?? ""} onChange={event => setStatus((event.target.value || undefined) as Status | undefined)}>
          <option value="">All statuses</option>{statuses.map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
        </select></label> : <label className="grid gap-1.5 text-sm font-medium">Action
        <select className={cn(selectClass, "font-normal")} value={action ?? ""} onChange={event => setAction((event.target.value || undefined) as AuditAction | undefined)}>
          <option value="">All actions</option><option value="suppression.added">Added</option><option value="suppression.removed">Removed</option>
        </select></label>}
      <label className="grid min-w-0 content-start gap-1.5 text-sm font-medium">From (UTC)
        <DatePicker value={from || null} max={to || undefined} placeholder="Any date" onValueChange={day => setFrom(day ?? "")} />
      </label>
      <label className="grid min-w-0 content-start gap-1.5 text-sm font-medium">Through (UTC)
        <DatePicker value={to || null} min={from || undefined} placeholder="Any date" onValueChange={day => setTo(day ?? "")} />
      </label>
      {(status || action || from || to) && <Button size="md" variant="ghost" onClick={() => {
        setStatus(undefined); setAction(undefined); setFrom(""); setTo("")
      }}>Clear audit filters</Button>}
    </div>
    <ul className={rowList}>
      {result.status === "LoadingFirstPage" ? <RowsSkeleton as="li" label="Loading audit entries…" className="flex items-center justify-between gap-x-4 px-3.5 py-3 text-sm">
        {row => <><LineSkeleton bar={row % 2 ? "w-48" : "w-64"} /><LineSkeleton className="text-xs" bar="w-28" /></>}
      </RowsSkeleton> : !result.results.length &&
        <li className="px-3.5 py-6 text-center text-sm text-muted-foreground"><span role="status">No matching entries.</span></li>}
      {kind === "consent" ? consent.results.map(row =>
        <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-3.5 py-3 text-sm" key={row._id} data-defer-row={result.results.length > 25 ? true : undefined}>
          <span className="min-w-0"><span className="font-medium tabular-nums">{row.phone}</span> · <span className="capitalize">{row.to.replaceAll("_", " ")}</span> · <span className="text-muted-foreground">{row.source}</span></span>
          <span className="text-xs text-muted-foreground">{date.format(row.at)}</span>
        </li>
      ) : suppression.results.map(row =>
        <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-3.5 py-3 text-sm" key={row._id} data-defer-row={result.results.length > 25 ? true : undefined}>
          <span className="min-w-0">{row.summary} <span className="text-muted-foreground">{row.metadata?.phone} {row.metadata?.reason}</span></span>
          <span className="text-xs text-muted-foreground">{date.format(row.at)}</span>
        </li>
      )}
    </ul>
    {result.status === "CanLoadMore" && <div><Button size="md" variant="outline" onClick={() => result.loadMore(25)}>Load more</Button></div>}
  </section>
}
