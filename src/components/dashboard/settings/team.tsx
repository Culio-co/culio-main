"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { ListSkeleton } from "@/components/dashboard/kit/states"

import { useState } from "react"
import { useMutation } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { can, PERMISSIONS, ROLE_LABELS, ROLES, type Role } from "../../../../convex/core/permissions"
import { ConfirmDialog, PageHeader, useRunAction, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { field, panel, SaveForm, selectClass, TextField } from "./forms"

type Member = FunctionReturnType<typeof api.workspace.team.members>[number]
type Branch = FunctionReturnType<typeof api.workspace.branchSettings.list>["branches"][number]
type TeamRole = Exclude<Role, "owner">

export function TeamSettings() {
  const { businessId, member } = useWorkspace()
  const members = useWorkspaceQuery(api.workspace.team.members, {})
  const invites = useWorkspaceQuery(api.workspace.team.invites, {})
  const branches = useWorkspaceQuery(api.workspace.branchSettings.list, {})
  return <div className="space-y-4">
    <PageHeader title="Team and roles" />
    {members && invites && branches ? <Team key={businessId} members={members} invites={invites} branches={branches.branches}
      owner={member.role === "owner"} /> : <ListSkeleton label="Loading team settings…" />}
  </div>
}

function RoleField({ owner, role = "agent" }: { owner: boolean; role?: TeamRole }) {
  const options = ROLES.filter(option => option !== "owner" && (owner || option !== "admin"))
  return <label className="grid gap-1.5 text-sm font-medium">Role
    <select name="role" className={selectClass} defaultValue={role}>
      {options.map(option => <option key={option} value={option}>{ROLE_LABELS[option]}</option>)}
    </select>
  </label>
}

function BranchFields({ branches, assigned = [] }: { branches: Branch[]; assigned?: Id<"branches">[] }) {
  return <fieldset className="flex flex-wrap gap-3">
    <legend className="mb-2 text-sm font-medium">Branch assignments</legend>
    {branches.map(branch => <label className="flex items-center gap-2 text-sm" key={branch._id}>
      <Checkbox name="branch" value={branch._id} defaultChecked={assigned.includes(branch._id)} />{branch.name}
    </label>)}
  </fieldset>
}

function Team({ owner, members, branches, invites }: {
  owner: boolean; members: Member[]; branches: Branch[]; invites: FunctionReturnType<typeof api.workspace.team.invites>
}) {
  const { businessId } = useWorkspace()
  const [showInvite, setShowInvite] = useState(false)
  const [selected, setSelected] = useState<Member["_id"]>()
  const [removing, setRemoving] = useState<Member["_id"]>()
  const [transferring, setTransferring] = useState(false)
  const submit = useMutation(api.workspace.team.invite)
  const resend = useMutation(api.workspace.team.resendInvite)
  const revoke = useMutation(api.workspace.team.revokeInvite)
  const change = useMutation(api.workspace.team.changeRole)
  const remove = useMutation(api.workspace.team.remove)
  const transfer = useMutation(api.workspace.team.transferOwnership)
  const run = useRunAction()
  const impact = useWorkspaceQuery(api.workspace.team.removalImpact, removing ? { memberId: removing } : "skip")
  const target = members.find(row => row._id === selected)
  const branchNames = (ids: Id<"branches">[]) => branches.filter(row => ids.includes(row._id)).map(row => row.name).join(", ") || "—"
  return <>
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Members</h2>
        <Button onClick={() => setShowInvite(value => !value)} aria-expanded={showInvite}>Invite team member</Button>
      </div>
      <div className="overflow-x-auto">
        <table role="table" data-responsive-table className="w-full whitespace-nowrap text-left text-sm">
          <thead role="rowgroup"><tr role="row" className="border-b text-muted-foreground">{["Name", "Email", "Role", "Branches", "Status", "Actions"].map(label => <th role="columnheader" scope="col" className="p-2 font-medium" key={label}>{label}</th>)}</tr></thead>
          <tbody role="rowgroup">{members.map(row => (
            <tr role="row" className="border-b last:border-0" key={row._id}>
              <th role="rowheader" scope="row" data-card-title className="p-2 font-normal">{row.name}</th>
              <td role="cell" data-label="Email" data-card-wide className="p-2">{row.email}</td>
              <td role="cell" data-label="Role" className="p-2">{ROLE_LABELS[row.role]}</td>
              <td role="cell" data-label="Branches" className="p-2">{branchNames(row.branchIds)}</td>
              <td role="cell" data-label="Status" className="p-2 capitalize">{row.status}</td>
              <td role="cell" className="p-2">{row.status === "active" && row.role !== "owner" && (owner || row.role !== "admin") &&
                <Button size="sm" variant="ghost" aria-label={"Manage " + row.name} onClick={() => { setSelected(row._id); setRemoving(undefined); setTransferring(false) }}>Manage</Button>}
              </td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
    {showInvite && <SaveForm label="Send invitation" success="Invitation queued for delivery." save={async form => {
      await submit({ businessId, email: field(form, "email"), role: field(form, "role") as TeamRole, branchIds: form.getAll("branch") as Id<"branches">[] })
      setShowInvite(false)
    }}>
      <h2 className="font-semibold">Invite a team member</h2>
      <TextField type="email" name="email" label="Email address" required />
      <RoleField owner={owner} /><BranchFields branches={branches} />
    </SaveForm>}
    {target && target.status === "active" && target.role !== "owner" && (owner || target.role !== "admin") &&
      <section className="space-y-2" key={target._id}>
        <SaveForm label="Save member" success="Member updated." save={async form => {
          await change({ businessId, memberId: target._id, role: field(form, "role") as TeamRole, branchIds: form.getAll("branch") as Id<"branches">[] })
          setSelected(undefined)
        }}>
          <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Manage {target.name}</h2>
            <Button variant="ghost" type="button" onClick={() => { setSelected(undefined); setRemoving(undefined) }}>Close</Button>
          </div>
          <RoleField owner={owner} role={target.role} /><BranchFields branches={branches} assigned={target.branchIds} />
        </SaveForm>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setRemoving(target._id)}>Remove member</Button>
          {owner && <Button variant="outline" onClick={() => setTransferring(true)}>Transfer ownership</Button>}
        </div>
        <ConfirmDialog open={transferring} onOpenChange={setTransferring} title="Transfer workspace ownership?"
          consequence={`Transfer ownership to ${target.name}. You will become an admin. Billing entitlements follow the new owner’s account.`}
          confirmLabel="Transfer ownership" destructive onConfirm={async () => {
            await transfer({ businessId, memberId: target._id })
            setSelected(undefined)
          }} />
        {removing === target._id && !impact && <p role="status" className="text-sm">Counting assigned conversations…</p>}
        {removing === target._id && impact && <ConfirmDialog open onOpenChange={open => { if (!open) setRemoving(undefined) }}
          title={`Remove ${target.name}?`}
          consequence={`${impact.capped ? "More than " : ""}${impact.count} assigned conversations will become unassigned.`}
          confirmLabel="Remove member" destructive onConfirm={async () => {
            await remove({ businessId, memberId: target._id })
            setRemoving(undefined)
            setSelected(undefined)
          }} />}
      </section>}
    <section className={panel}>
      <h2 className="font-semibold">Invitations</h2>
      {!invites.length && <p className="text-sm text-muted-foreground">No invitations yet.</p>}
      {invites.map(row => <div key={row._id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 last:border-0">
        <div><p className="break-all text-sm font-medium">{row.email}</p>
          <p className="text-xs text-muted-foreground">{ROLE_LABELS[row.role]} · {branchNames(row.branchIds)} · {row.status}</p>
        </div>
        {(row.status === "pending" || row.status === "expired") && (owner || row.role !== "admin") && <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => run(() => resend({ businessId, inviteId: row._id }))}>Resend</Button>
          {row.status === "pending" && <Button size="sm" variant="ghost" onClick={() => run(() => revoke({ businessId, inviteId: row._id }))}>Revoke</Button>}
        </div>}
      </div>)}
    </section>
    <details className={panel}>
      <summary className="cursor-pointer font-semibold">Role permissions</summary>
      <div className="overflow-x-auto">
        <table role="table" data-responsive-table className="w-full whitespace-nowrap text-sm">
          <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col" className="p-2 text-left">Permission</th>{ROLES.map(role => <th role="columnheader" scope="col" className="p-2" key={role}>{ROLE_LABELS[role]}</th>)}</tr></thead>
          <tbody role="rowgroup">{PERMISSIONS.map(permission => <tr role="row" className="border-t" key={permission}>
            <th role="rowheader" scope="row" data-card-title className="p-2 text-left font-normal">{permission.replace(".", " · ")}</th>
            {ROLES.map(role => <td role="cell" key={role} data-label={ROLE_LABELS[role]} className="p-2 text-center">{can(role, permission) ? "Yes" : "—"}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </details>
  </>
}
