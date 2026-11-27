"use client"

import { ListSkeleton } from "@/components/dashboard/kit/states"

import { useState } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { ROLE_LABELS } from "../../../../convex/core/permissions"
import { ConfirmDialog, PageHeader, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { panel } from "./forms"

export function SecuritySettings() {
  const { business, businessId } = useWorkspace()
  const account = useWorkspaceQuery(api.workspace.security.account, {})
  const history = useWorkspacePaginatedQuery(api.workspace.security.recentAudit, {}, 15)
  const revoke = useMutation(api.workspace.security.revokeOtherSessions)
  const [confirm, setConfirm] = useState(false)
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: business.timezone })
  return <div className="space-y-4">
    <PageHeader title="Security" />
    <section className={panel}>
      <h2 className="font-semibold">Signed-in account</h2>
      {account ? <>
        <div><p>{account.name}</p><p className="text-sm text-muted-foreground">{account.email} · {ROLE_LABELS[account.role]}</p></div>
        <div><Button variant="outline" onClick={() => setConfirm(true)}>Sign out everywhere else</Button></div>
      </> : <ListSkeleton label="Loading account…" />}
    </section>
    <section className={panel}>
      <h2 className="font-semibold">Recent workspace activity</h2>
      {history.status === "LoadingFirstPage" ? <ListSkeleton label="Loading audit log…" /> :
        !history.results.length && <p className="text-sm text-muted-foreground">No audit activity yet.</p>}
      <ul className="divide-y">{history.results.map(row => <li key={row._id} className="py-2 text-sm">
        <p>{row.summary}</p><time className="text-xs text-muted-foreground" dateTime={new Date(row.at).toISOString()}>{date.format(row.at)} · {row.actorType}</time>
      </li>)}</ul>
      {(history.status === "CanLoadMore" || history.status === "LoadingMore") &&
        <div><Button variant="outline" loading={history.status === "LoadingMore"} onClick={() => history.loadMore(15)}>Load more activity</Button></div>}
    </section>
    <ConfirmDialog open={confirm} onOpenChange={setConfirm}
      title="Sign out everywhere else?" consequence="Other devices and browsers will need to sign in again. This session stays signed in."
      confirmLabel="Sign out other sessions" onConfirm={async () => {
        const count = await revoke({ businessId })
        toast.success(count ? `Signed out ${count} other ${count === 1 ? "session" : "sessions"}.` : "No other sessions were active.")
      }} />
  </div>
}
