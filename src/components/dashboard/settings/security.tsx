"use client"

import { useState } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { ROLE_LABELS } from "../../../../convex/core/permissions"
import { Skeleton } from "@/components/ui/skeleton"
import { Avatar, ConfirmDialog, LineSkeleton, PageBody, PageHeader, Pill, RowsSkeleton, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { panel, PanelHeading } from "./forms"

export function SecuritySettings() {
  const { business, businessId } = useWorkspace()
  const account = useWorkspaceQuery(api.workspace.security.account, {})
  const history = useWorkspacePaginatedQuery(api.workspace.security.recentAudit, {}, 15)
  const revoke = useMutation(api.workspace.security.revokeOtherSessions)
  const [confirm, setConfirm] = useState(false)
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: business.timezone })
  return <PageBody>
    <PageHeader title="Security" description="Your sessions and a record of changes in this workspace." />
    <section className={panel}>
      <PanelHeading title="Signed-in account" />
      {account ? <div className="flex flex-wrap items-center gap-3 rounded-xl border border-edge px-3.5 py-3">
        <Avatar name={account.name || account.email} />
        <div className="grid min-w-0 flex-1 gap-0.5">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium">{account.name}<Pill tone="orange">{ROLE_LABELS[account.role]}</Pill></p>
          <p className="truncate text-xs text-muted-foreground">{account.email}</p>
        </div>
        <Button size="md" variant="outline" onClick={() => setConfirm(true)}>Sign out everywhere else</Button>
      </div> : <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl border border-edge px-3.5 py-3">
        <span className="sr-only">Loading account…</span>
        <Skeleton className="size-8 shrink-0 rounded-full" />
        <div aria-hidden className="grid min-w-0 flex-1 gap-0.5">
          <span className="flex items-center gap-2"><LineSkeleton className="text-sm" bar="w-28" /><Skeleton className="h-5.5 w-12 rounded-md" /></span>
          <LineSkeleton className="text-xs" bar="w-40" />
        </div>
        <Skeleton className="h-9 w-44 rounded-xl" />
      </div>}
    </section>
    <section className={panel}>
      <PanelHeading title="Recent workspace activity" />
      {history.status === "LoadingFirstPage" ? <ul className="divide-y divide-edge rounded-xl border border-edge">
        <RowsSkeleton as="li" rows={6} label="Loading audit log…" className="flex items-center justify-between gap-x-4 px-3.5 py-3 text-sm">
          {row => <><LineSkeleton bar={row % 3 ? "w-36" : "w-52"} /><LineSkeleton className="text-xs" bar="w-36" /></>}
        </RowsSkeleton>
      </ul> :
        !history.results.length && <p className="rounded-xl border border-dashed border-edge px-4 py-6 text-center text-sm text-muted-foreground">No audit activity yet.</p>}
      {history.results.length > 0 && <ul className="divide-y divide-edge rounded-xl border border-edge">{history.results.map(row => <li key={row._id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-3.5 py-3 text-sm">
        <p className="min-w-0">{row.summary}</p><time className="text-xs text-muted-foreground" dateTime={new Date(row.at).toISOString()}>{date.format(row.at)} · <span className="capitalize">{row.actorType}</span></time>
      </li>)}</ul>}
      {(history.status === "CanLoadMore" || history.status === "LoadingMore") &&
        <div><Button size="md" variant="outline" loading={history.status === "LoadingMore"} loadingText="Loading…" onClick={() => history.loadMore(15)}>Load more activity</Button></div>}
    </section>
    <ConfirmDialog open={confirm} onOpenChange={setConfirm}
      title="Sign out everywhere else?" consequence="Other devices and browsers will need to sign in again. This session stays signed in."
      confirmLabel="Sign out other sessions" pendingLabel="Signing out…" onConfirm={async () => {
        const count = await revoke({ businessId })
        toast.success(count ? `Signed out ${count} other ${count === 1 ? "session" : "sessions"}.` : "No other sessions were active.")
      }} />
  </PageBody>
}
