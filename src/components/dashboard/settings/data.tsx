"use client"

import { ListSkeleton } from "@/components/dashboard/kit/states"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useState } from "react"
import { useAction, useMutation } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { ConfirmDialog, PageHeader, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { SampleDataSettings } from "@/components/dashboard/home/sample-data"
import { panel } from "./forms"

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
  return <div className="space-y-4">
    <PageHeader title="Data import and export" />
    <Imports locked={locked} />
    <Exports locked={locked} canExportContacts={can("contacts.export")} />
    {!locked && <SampleDataSettings embedded />}
    {isOwner && <section className={panel}>
      <h2 className="font-semibold">Workspace deletion</h2>
      {locked ? <div className="space-y-2 text-sm">
        <p>This workspace is read-only while support reviews its deletion request.</p>
        <p className="text-muted-foreground">{business.deletionNoticeStatus === "sent" ? "Support has been notified." :
          business.deletionNoticeStatus === "failed" ? "The email notification failed. Contact support to follow up." : "The support notification is queued."}</p>
        <a href="mailto:contact@culio.co" className="underline underline-offset-4">Contact support</a>
      </div> : <div className="space-y-2">
        <p className="text-sm text-muted-foreground">Submit a request to support. Your workspace will become read-only while they review it.</p>
        <Button variant="destructive" onClick={() => setConfirm(true)}>Request workspace deletion</Button>
      </div>}
    </section>}
    <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Request workspace deletion?"
      consequence="This puts the workspace in read-only mode, pauses new sends, and emails a deletion request to support."
      confirmation={confirmation} confirmLabel="Submit deletion request" destructive
      onConfirm={async () => { await request({ businessId, confirmation }) }} />
  </div>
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
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-semibold">Contact import history</h2>
      {!locked && <Link href="/dashboard/contacts/import" className="text-sm underline underline-offset-4">Import contacts</Link>}
    </div>
    {rows.status === "LoadingFirstPage" ? <ListSkeleton label="Loading imports…" /> : !rows.results.length ?
      <p className="text-sm text-muted-foreground">No contact imports yet.</p> :
      <ul className="divide-y">
        {rows.results.map(job => <li key={job._id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <div className="min-w-0">
            <Link className="break-words font-medium underline-offset-4 hover:underline" href={"/dashboard/contacts/import?import=" + job._id}>{job.fileName}</Link>
            <p className="text-xs text-muted-foreground"><span className="capitalize">{job.status}</span> · {date.format(job.createdAt)} · {job.counts.imported} imported · {job.counts.updated} updated · {job.counts.skipped} skipped · {job.counts.invalid} invalid</p>
          </div>
          {(job.status === "completed" || job.status === "failed") && (job.counts.skipped > 0 || job.counts.invalid > 0) && !locked && (
            download?.id === job._id
              ? <a className="underline" href={download.url} download="contact-import-errors.csv">Download errors CSV</a>
              : <Button variant="outline" size="sm" disabled={!!busy} loading={busy === job._id} onClick={async () => {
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
      <div><Button variant="outline" loading={rows.status === "LoadingMore"} onClick={() => rows.loadMore(15)}>Load more imports</Button></div>}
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
    <h2 className="font-semibold">CSV exports</h2>
    <p className="text-sm text-muted-foreground">Conversation exports contain one row per thread with contact, status, channel, and dates. Download links expire after five minutes.</p>
    {!locked && <div className="flex flex-wrap gap-2">
      {canExportContacts && <Button variant="outline" disabled={!!busy} loading={busy === "contact"} onClick={async () => {
        setBusy("contact")
        try {
          const result = await run(() => contactExport({ businessId, selection: { filters: {} } }))
          if (result?.url) setContacts({ url: result.url, count: result.count })
        } finally { setBusy(undefined) }
      }}>Export contacts</Button>}
      <Button variant="outline" disabled={!!busy || status?.status === "pending"} loading={busy === "conversation"} onClick={async () => {
        setBusy("conversation")
        try {
          const result = await run(() => start({ businessId }))
          if (result) setConversationId(result)
        } finally { setBusy(undefined) }
      }}>Export conversations</Button>
    </div>}
    {contacts && <a className="text-sm underline" href={contacts.url} download="contacts.csv">Download contacts CSV ({contacts.count} rows)</a>}
    {reference && (status === undefined || status?.status === "pending") && <p role="status" className="text-sm">Preparing your conversation export…</p>}
    {status?.status === "ready" && status.url &&
      <a className="text-sm underline" href={status.url} download="conversations.csv">Download conversations CSV ({status.count} rows)</a>}
    {status?.status === "failed" && <p role="status" className="text-sm text-destructive">The export could not be prepared. Try again.</p>}
    {reference && status === null && <p className="text-sm text-muted-foreground">This conversation export is no longer available.</p>}
  </section>
}
