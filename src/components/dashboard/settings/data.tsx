"use client"

import { Skeleton } from "@/components/ui/skeleton"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useState } from "react"
import { useAction, useMutation } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { ConfirmDialog, LineSkeleton, PageBody, PageHeader, RowsSkeleton, StatusBadge, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button, buttonVariants } from "@/components/ui/button"
import { SampleDataSettings } from "@/components/dashboard/home/sample-data"
import { dangerPanel, panel, PanelHeading } from "./forms"

export function DataSettings() {
  const { businessId } = useWorkspace()
  return <WorkspaceData key={businessId} />
}

function WorkspaceData() {
  const { business, businessId, member, can } = useWorkspace()
  const locked = business.deletionRequestedAt !== undefined
  const [confirm, setConfirm] = useState(false)
  const request = useMutation(api.workspace.deletion.request)
  const isOwner = member.role === "owner" && member.userId === business.ownerUserId
  const confirmation = "DELETE " + business.name
  return <PageBody>
    <PageHeader title="Data import and export" description="Bring contacts in, take your data out, and manage your workspace." />
    <Imports locked={locked} />
    <Exports locked={locked} canExportContacts={can("contacts.export")} />
    {!locked && <SampleDataSettings embedded />}
    {isOwner && <section className={dangerPanel}>
      <PanelHeading title={<span className="text-destructive">Workspace deletion</span>}
        description={locked ? undefined : "Submit a request to support. Your workspace will become read-only while they review it."}
        actions={!locked && <Button size="md" variant="destructive" onClick={() => setConfirm(true)}>Request workspace deletion</Button>} />
      {locked && <div className="grid gap-1.5 text-sm">
        <p>This workspace is read-only while support reviews its deletion request.</p>
        <p className="text-muted-foreground">{business.deletionNoticeStatus === "sent" ? "Support has been notified." :
          business.deletionNoticeStatus === "failed" ? "The email notification failed. Contact support to follow up." : "The support notification is queued."}</p>
        <a href="mailto:contact@culio.co" className="w-fit font-medium underline underline-offset-4">Contact support</a>
      </div>}
    </section>}
    <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Request workspace deletion?"
      consequence="This puts the workspace in read-only mode, pauses new sends, and emails a deletion request to support."
      confirmation={confirmation} confirmLabel="Submit deletion request" pendingLabel="Submitting…" destructive
      onConfirm={async () => { await request({ businessId, confirmation }) }} />
  </PageBody>
}

function Imports({ locked }: { locked: boolean }) {
  const { business, businessId } = useWorkspace()
  const rows = useWorkspacePaginatedQuery(api.workspace.data.importHistory, {}, 15)
  const report = useAction(api.imports.actions.errors)
  const run = useRunAction()
  const [busy, setBusy] = useState<Id<"imports">>()
  const [download, setDownload] = useState<{ id: Id<"imports">; url: string }>()
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: business.timezone })
  return <section className={panel}>
    <PanelHeading title="Contact import history"
      actions={!locked && <Link href="/dashboard/contacts/import" className={buttonVariants({ size: "md", variant: "outline" })}>Import contacts</Link>} />
    {rows.status === "LoadingFirstPage" ? <ul className="divide-y divide-edge rounded-xl border border-edge">
      <RowsSkeleton as="li" rows={2} label="Loading imports…" className="grid gap-0.5 px-3.5 py-3 text-sm">
        <span className="flex items-center gap-2"><LineSkeleton className="font-medium" bar="w-36" /><Skeleton className="h-5.5 w-16 rounded-md" /></span>
        <LineSkeleton className="text-xs" bar="w-72" />
      </RowsSkeleton>
    </ul> : !rows.results.length ?
      <p className="rounded-xl border border-dashed border-edge px-4 py-6 text-center text-sm text-muted-foreground">No contact imports yet.</p> :
      <ul className="divide-y divide-edge rounded-xl border border-edge">
        {rows.results.map(job => <li key={job._id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3 text-sm">
          <div className="grid min-w-0 gap-0.5">
            <span className="flex flex-wrap items-center gap-2">
              <Link className="font-medium wrap-break-word underline-offset-4 hover:underline" href={"/dashboard/contacts/import?import=" + job._id}>{job.fileName}</Link>
              <StatusBadge status={job.status} />
            </span>
            <p className="text-xs text-muted-foreground">{date.format(job.createdAt)} · {job.counts.imported} imported · {job.counts.updated} updated · {job.counts.skipped} skipped · {job.counts.invalid} invalid</p>
          </div>
          {(job.status === "completed" || job.status === "failed") && (job.counts.skipped > 0 || job.counts.invalid > 0) && !locked && (
            download?.id === job._id
              ? <a className="font-medium text-primary underline underline-offset-4" href={download.url} download="contact-import-errors.csv">Download errors CSV</a>
              : <Button variant="outline" size="sm" disabled={!!busy} loading={busy === job._id} loadingText="Preparing…" onClick={async () => {
                setBusy(job._id)
                try {
                  const result = await run(() => report({ businessId, importId: job._id }))
                  if (result) setDownload({ id: job._id, url: result.url })
                } finally { setBusy(undefined) }
              }}>Prepare error CSV</Button>
          )}
        </li>)}
      </ul>}
    {(rows.status === "CanLoadMore" || rows.status === "LoadingMore") &&
      <div><Button size="md" variant="outline" loading={rows.status === "LoadingMore"} loadingText="Loading…" onClick={() => rows.loadMore(15)}>Load more imports</Button></div>}
  </section>
}

function Exports({ locked, canExportContacts }: { locked: boolean; canExportContacts: boolean }) {
  const { businessId } = useWorkspace()
  const run = useRunAction()
  const params = useSearchParams()
  const [conversationId, setConversationId] = useState<string>()
  const [busy, setBusy] = useState<"contact" | "conversation">()
  const [contacts, setContacts] = useState<{ url: string; count: number }>()
  const contactExport = useAction(api.contacts.actions.export)
  const start = useMutation(api.workspace.data.startConversationExport)
  const reference = conversationId ?? params.get("conversationExport")
  const status = useWorkspaceQuery(api.workspace.data.conversationExportStatus, reference ? { reference } : "skip")
  return <section className={panel}>
    <PanelHeading title="CSV exports" description="Conversation exports contain one row per thread with contact, status, channel, and dates. Download links expire after five minutes." />
    {!locked && <div className="flex flex-wrap gap-2">
      {canExportContacts && <Button size="md" variant="outline" disabled={!!busy} loading={busy === "contact"} loadingText="Exporting…" onClick={async () => {
        setBusy("contact")
        try {
          const result = await run(() => contactExport({ businessId, selection: { filters: {} } }))
          if (result?.url) setContacts({ url: result.url, count: result.count })
        } finally { setBusy(undefined) }
      }}>Export contacts</Button>}
      <Button size="md" variant="outline" disabled={!!busy || status?.status === "pending"} loading={busy === "conversation"} loadingText="Exporting…" onClick={async () => {
        setBusy("conversation")
        try {
          const result = await run(() => start({ businessId }))
          if (result) setConversationId(result)
        } finally { setBusy(undefined) }
      }}>Export conversations</Button>
    </div>}
    {contacts && <a className="w-fit text-sm font-medium text-primary underline underline-offset-4" href={contacts.url} download="contacts.csv">Download contacts CSV ({contacts.count} rows)</a>}
    {reference && (status === undefined || status?.status === "pending") && <p role="status" className="text-sm text-muted-foreground">Preparing your conversation export…</p>}
    {status?.status === "ready" && status.url &&
      <a className="w-fit text-sm font-medium text-primary underline underline-offset-4" href={status.url} download="conversations.csv">Download conversations CSV ({status.count} rows)</a>}
    {status?.status === "failed" && <p role="status" className="text-sm text-destructive">The export could not be prepared. Try again.</p>}
    {reference && status === null && <p className="text-sm text-muted-foreground">This conversation export is no longer available.</p>}
  </section>
}
