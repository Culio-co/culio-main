"use client"

import { ListSkeleton } from "@/components/dashboard/kit/states"

import { useState } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { ROLE_LABELS } from "../../../../convex/core/permissions"
import { Avatar, ConfirmDialog, PageBody, PageHeader, Pill, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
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
      </div> : <ListSkeleton bare label="Loading account…" />}
    </section>
    <section className={panel}>
      <PanelHeading title="Recent workspace activity" />
      {history.status === "LoadingFirstPage" ? <ListSkeleton bare label="Loading audit log…" /> :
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
