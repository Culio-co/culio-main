"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { Skeleton } from "@/components/ui/skeleton"

import { useState, type FormEvent } from "react"
import { useMutation } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import {
  IconArrowRight, IconChartBar, IconCheck, IconCrown, IconDots, IconHeadset, IconInfoCircle, IconPlus,
  IconShieldLock, IconSpeakerphone, IconUserShield, type Icon,
} from "@tabler/icons-react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { can, PERMISSIONS, ROLE_LABELS, ROLES, type Role } from "../../../../convex/core/permissions"
import {
  Avatar, ConfirmDialog, LineSkeleton, loadingFormClassName, PageBody, PageHeader, Pill, RelativeTime, SearchField, StatusBadge, selectClassName, tabClassName,
  TabIndicator, tabListClassName, useRunAction, useWorkspace, useWorkspaceQuery,
} from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { field, panel, PanelHeading, SaveForm, selectClass } from "./forms"

type Member = FunctionReturnType<typeof api.workspace.team.members>[number]
type Branch = FunctionReturnType<typeof api.workspace.branchSettings.list>["branches"][number]
type TeamRole = Exclude<Role, "owner">

const roleIcons: Record<Role, Icon> = {
  owner: IconCrown, admin: IconUserShield, marketer: IconSpeakerphone, agent: IconHeadset, analyst: IconChartBar,
}
const tableWrap = "min-w-0 overflow-x-auto md:rounded-xl md:border md:border-edge md:bg-card"
const headRow = "md:bg-muted/45 text-xs text-muted-foreground"
const th = "h-10 px-3 text-left font-medium first:pl-4 last:pr-4"
const td = "px-3 py-3 align-middle first:pl-4 last:pr-4 md:border-t md:border-edge"
const row = "bg-card transition-colors md:hover:bg-muted/35"

function RolePill({ role }: { role: Role }) {
  const RoleIcon = roleIcons[role]
  return <Pill tone="orange" icon={<RoleIcon aria-hidden />}>{ROLE_LABELS[role]}</Pill>
}

export function TeamSettings() {
  const { businessId, member } = useWorkspace()
  const members = useWorkspaceQuery(api.workspace.team.members, {})
  const invites = useWorkspaceQuery(api.workspace.team.invites, {})
  const branches = useWorkspaceQuery(api.workspace.branchSettings.list, {})
  const ready = members && invites && branches
  const [showInvite, setShowInvite] = useState(false)
  const [showRoles, setShowRoles] = useState(false)
  return <PageBody>
    <PageHeader title="Members" description="Invite your team and choose what each person can do."
      actions={<>
        <Button size="md" variant="outline" aria-expanded={showRoles} onClick={() => setShowRoles(value => !value)}>Roles & Permissions</Button>
        <Button size="md" onClick={() => setShowInvite(value => !value)} aria-expanded={showInvite} disabled={!ready}>
          <IconPlus aria-hidden /> Invite to workspace
        </Button>
      </>} />
    {ready ? <Team key={businessId} members={members} invites={invites} branches={branches.branches}
      owner={member.role === "owner"} currentUserId={member.userId} showInvite={showInvite} setShowInvite={setShowInvite}
      showRoles={showRoles} setShowRoles={setShowRoles} /> : <TeamSkeleton />}
  </PageBody>
}

/** The members view before it loads: real tabs and table headings, the toolbar as bars, and placeholder member rows. */
function TeamSkeleton() {
  return <>
    <div role="tablist" aria-label="Team views" className={tabListClassName} inert>
      <TabIndicator />
      <button type="button" role="tab" aria-selected className={tabClassName}>Team members</button>
      <button type="button" role="tab" aria-selected={false} className={tabClassName}>Invitations</button>
    </div>
    <div className="grid gap-3">
      <div className={cn("flex flex-wrap items-center gap-2", loadingFormClassName)} inert>
        <SearchField label="Search members" placeholder="Search by name or email…" />
        <select aria-label="Filter by role" className={cn(selectClassName, "w-auto")}><option>All roles</option></select>
        <LineSkeleton className="ml-auto text-sm" bar="w-44" />
      </div>
      <div role="status" className={tableWrap}>
        <span className="sr-only">Loading members…</span>
        <table aria-hidden data-responsive-table className="w-full text-sm whitespace-nowrap">
          <thead><tr className={headRow}>
            {["Member", "Role", "Branches", "Status", "Joined"].map(label => <th scope="col" className={th} key={label}>{label}</th>)}
            <th scope="col" className={th} />
          </tr></thead>
          <tbody>
            {[0, 1, 2].map(index => <tr className={row} key={index}>
                <td data-card-title className={td}>
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Skeleton className="hidden size-8 shrink-0 rounded-full md:block" />
                    <span className="grid min-w-0">
                      <LineSkeleton className="font-medium" bar={index % 2 ? "w-24" : "w-32"} />
                      <LineSkeleton className="text-xs" bar="w-40" />
                    </span>
                  </span>
                </td>
                <td data-label="Role" className={td}><Skeleton className="h-5.5 w-16 rounded-md" /></td>
                <td data-label="Branches" className={td}><LineSkeleton bar="w-24" /></td>
                <td data-label="Status" className={td}><LineSkeleton bar="w-14" /></td>
                <td data-label="Joined" className={td}><LineSkeleton bar="w-20" /></td>
                <td className={cn(td, "w-px")}><span className="block size-7" /></td>
              </tr>)}
          </tbody>
        </table>
      </div>
    </div>
  </>
}

function RoleField({ owner, role = "agent", className }: { owner: boolean; role?: TeamRole; className?: string }) {
  const options = ROLES.filter(option => option !== "owner" && (owner || option !== "admin"))
  return <label className={cn("grid min-w-0 content-start gap-1.5 text-sm font-medium", className)}>Role
    <select name="role" className={cn(selectClass, "font-normal")} defaultValue={role}>
      {options.map(option => <option key={option} value={option}>{ROLE_LABELS[option]}</option>)}
    </select>
  </label>
}

function BranchFields({ branches, assigned = [] }: { branches: Branch[]; assigned?: Id<"branches">[] }) {
  return <fieldset className="grid gap-2">
    <legend className="mb-2 text-sm font-medium">Branch assignments</legend>
    <div className="flex flex-wrap gap-2">
      {branches.map(branch => <label key={branch._id}
        className="flex cursor-pointer items-center gap-2 rounded-lg border border-edge bg-card px-2.5 py-1.5 text-sm has-checked:border-primary/40 has-checked:bg-primary/5">
        <Checkbox name="branch" value={branch._id} defaultChecked={assigned.includes(branch._id)} />{branch.name}
      </label>)}
    </div>
  </fieldset>
}

function InviteDialog({ owner, branches, onClose }: { owner: boolean; branches: Branch[]; onClose: () => void }) {
  const { businessId, business } = useWorkspace()
  const submit = useMutation(api.workspace.team.invite)
  const run = useRunAction()
  const [busy, setBusy] = useState(false)
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    setBusy(true)
    try {
      if (await run(async () => {
        await submit({ businessId, email: field(form, "email"), role: field(form, "role") as TeamRole, branchIds: form.getAll("branch") as Id<"branches">[] })
        return true
      })) {
        toast.success("Invitation queued for delivery.")
        onClose()
      }
    } finally { setBusy(false) }
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" showCloseButton={!busy}
      render={<form method="post" onSubmit={send} />}
      footer={<DialogFooter>
        <Button size="md" type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button size="md" type="submit" loading={busy} loadingText="Sending…">Send invitation</Button>
      </DialogFooter>}>
      <DialogTitle>Invite to workspace</DialogTitle>
      <DialogDescription>Bring your team into {business.name}.</DialogDescription>
      <fieldset disabled={busy} className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <label className="grid min-w-0 content-start gap-1.5 text-sm font-medium">Email address
            <Input type="email" name="email" required placeholder="example@culio.co" autoComplete="off" className="font-normal" />
          </label>
          <RoleField owner={owner} />
        </div>
        {branches.length > 0 && <BranchFields branches={branches} />}
        <p className="flex gap-2 rounded-lg bg-muted/60 px-3 py-2.5 text-xs text-muted-foreground">
          <IconInfoCircle aria-hidden className="mt-px size-4 shrink-0" />
          They get an invitation email and join once they accept. You can change their role or revoke the invitation later.
        </p>
      </fieldset>
    </DialogContent>
  </Dialog>
}

function Team({ owner, members, branches, invites, currentUserId, showInvite, setShowInvite, showRoles, setShowRoles }: {
  owner: boolean; members: Member[]; branches: Branch[]; invites: FunctionReturnType<typeof api.workspace.team.invites>
  currentUserId: string; showInvite: boolean; setShowInvite: (value: boolean) => void
  showRoles: boolean; setShowRoles: (value: boolean) => void
}) {
  const { businessId } = useWorkspace()
  const [tab, setTab] = useState<"members" | "invites">("members")
  const [search, setSearch] = useState("")
  const [roleFilter, setRoleFilter] = useState<Role | "">("")
  const [selected, setSelected] = useState<Member["_id"]>()
  const [removing, setRemoving] = useState<Member["_id"]>()
  const [transferring, setTransferring] = useState(false)
  const resend = useMutation(api.workspace.team.resendInvite)
  const revoke = useMutation(api.workspace.team.revokeInvite)
  const change = useMutation(api.workspace.team.changeRole)
  const remove = useMutation(api.workspace.team.remove)
  const transfer = useMutation(api.workspace.team.transferOwnership)
  const run = useRunAction()
  const target = members.find(row => row._id === selected)
  const branchNames = (ids: Id<"branches">[]) => branches.filter(row => ids.includes(row._id)).map(row => row.name).join(", ") || "—"
  const query = search.trim().toLowerCase()
  const matches = (email: string, role: Role, name = "") =>
    (!roleFilter || role === roleFilter) && (!query || name.toLowerCase().includes(query) || email.toLowerCase().includes(query))
  const visibleMembers = members.filter(row => matches(row.email, row.role, row.name))
  const visibleInvites = invites.filter(row => matches(row.email, row.role))
  const activeCount = members.filter(row => row.status === "active").length
  const pendingCount = invites.filter(row => row.status === "pending").length

  return <>
    <div role="tablist" aria-label="Team views" className={tabListClassName}>
      <TabIndicator />
      <button type="button" role="tab" aria-selected={tab === "members"} className={tabClassName} onClick={() => setTab("members")}>Team members</button>
      <button type="button" role="tab" aria-selected={tab === "invites"} className={tabClassName} onClick={() => setTab("invites")}>
        Invitations
        {pendingCount > 0 && <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums">{pendingCount}</span>}
      </button>
    </div>

    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchField label={tab === "members" ? "Search members" : "Search invitations"} placeholder="Search by name or email…"
          value={search} onChange={event => setSearch(event.target.value)} />
        <select aria-label="Filter by role" className={cn(selectClassName, "w-auto")} value={roleFilter}
          onChange={event => setRoleFilter(event.target.value as Role | "")}>
          <option value="">All roles</option>
          {ROLES.map(role => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
        </select>
        <p className="ml-auto text-sm text-muted-foreground">
          {tab === "members" ? `${activeCount} ${activeCount === 1 ? "person" : "people"} in this workspace` : `${pendingCount} pending`}
        </p>
      </div>

      {tab === "members" ? <div className={tableWrap}>
        <table role="table" aria-label="Members" data-responsive-table className="w-full text-sm whitespace-nowrap">
          <thead role="rowgroup"><tr role="row" className={headRow}>
            {["Member", "Role", "Branches", "Status", "Joined"].map(label => <th role="columnheader" scope="col" className={th} key={label}>{label}</th>)}
            <th role="columnheader" scope="col" className={th}><span className="sr-only">Actions</span></th>
          </tr></thead>
          <tbody role="rowgroup">
            {!visibleMembers.length && <tr role="row"><td role="cell" colSpan={6} className={cn(td, "py-8 text-center text-muted-foreground")}>No members match your search.</td></tr>}
            {visibleMembers.map(member => {
              const manageable = member.status === "active" && member.role !== "owner" && (owner || member.role !== "admin")
              return <tr role="row" className={row} key={member._id}>
                <th role="rowheader" scope="row" data-card-title className={cn(td, "font-normal")}>
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="hidden shrink-0 md:inline-flex"><Avatar name={member.name || member.email} className="size-8" /></span>
                    <span className="grid min-w-0 text-left">
                      <span className="truncate font-medium">{member.name}{member.userId === currentUserId && <span className="ml-1 font-normal text-muted-foreground">(You)</span>}</span>
                      <span className="truncate text-xs text-muted-foreground">{member.email}</span>
                    </span>
                  </span>
                </th>
                <td role="cell" data-label="Role" className={td}><RolePill role={member.role} /></td>
                <td role="cell" data-label="Branches" className={cn(td, "text-muted-foreground")}>{branchNames(member.branchIds)}</td>
                <td role="cell" data-label="Status" className={td}>
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden className={cn("size-1.5 rounded-full", member.status === "active" ? "bg-green-600 dark:bg-green-400" : "bg-muted-foreground/50")} />
                    <span className="capitalize">{member.status}</span>
                  </span>
                </td>
                <td role="cell" data-label="Joined" className={cn(td, "text-muted-foreground")}><RelativeTime at={member.createdAt} /></td>
                <td role="cell" className={cn(td, "w-px text-right")}>
                  {manageable && <Button size="icon-sm" variant="ghost" className="rounded-lg text-muted-foreground" aria-label={"Manage " + member.name}
                    aria-pressed={selected === member._id}
                    onClick={() => { setSelected(member._id); setRemoving(undefined); setTransferring(false) }}>
                    <IconDots aria-hidden className="size-4.5" />
                  </Button>}
                </td>
              </tr>
            })}
          </tbody>
        </table>
      </div> : <div className={tableWrap}>
        <table role="table" aria-label="Invitations" data-responsive-table className="w-full text-sm whitespace-nowrap">
          <thead role="rowgroup"><tr role="row" className={headRow}>
            {["Email", "Role", "Branches", "Status"].map(label => <th role="columnheader" scope="col" className={th} key={label}>{label}</th>)}
            <th role="columnheader" scope="col" className={th}><span className="sr-only">Actions</span></th>
          </tr></thead>
          <tbody role="rowgroup">
            {!visibleInvites.length && <tr role="row"><td role="cell" colSpan={5} className={cn(td, "py-8 text-center text-muted-foreground")}>
              {invites.length ? "No invitations match your search." : "No invitations yet."}
            </td></tr>}
            {visibleInvites.map(invite => <tr role="row" className={row} key={invite._id}>
              <th role="rowheader" scope="row" data-card-title className={cn(td, "font-medium break-all whitespace-normal")}>{invite.email}</th>
              <td role="cell" data-label="Role" className={td}><RolePill role={invite.role} /></td>
              <td role="cell" data-label="Branches" className={cn(td, "text-muted-foreground")}>{branchNames(invite.branchIds)}</td>
              <td role="cell" data-label="Status" className={td}><StatusBadge status={invite.status} /></td>
              <td role="cell" className={cn(td, "text-right")}>
                {(invite.status === "pending" || invite.status === "expired") && (owner || invite.role !== "admin") && <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" onClick={() => run(() => resend({ businessId, inviteId: invite._id }))}>Resend</Button>
                  {invite.status === "pending" && <Button size="sm" variant="ghost" onClick={() => run(() => revoke({ businessId, inviteId: invite._id }))}>Revoke</Button>}
                </div>}
              </td>
            </tr>)}
          </tbody>
        </table>
      </div>}
    </div>

    {target && target.status === "active" && target.role !== "owner" && (owner || target.role !== "admin") &&
      <section className="grid gap-3" key={target._id} aria-label={"Manage " + target.name}>
        <SaveForm label="Save member" success="Member updated." title={"Manage " + target.name} description={target.email}
          actions={<Button variant="ghost" size="sm" type="button" onClick={() => { setSelected(undefined); setRemoving(undefined) }}>Close</Button>}
          save={async form => {
            await change({ businessId, memberId: target._id, role: field(form, "role") as TeamRole, branchIds: form.getAll("branch") as Id<"branches">[] })
            setSelected(undefined)
          }}>
          <RoleField owner={owner} role={target.role} className="sm:max-w-xs" /><BranchFields branches={branches} assigned={target.branchIds} />
        </SaveForm>
        <div className="flex flex-wrap gap-2">
          <Button size="md" variant="outline" className="text-destructive hover:text-destructive" onClick={() => setRemoving(target._id)}>Remove member</Button>
          {owner && <Button size="md" variant="outline" onClick={() => setTransferring(true)}>Transfer ownership</Button>}
        </div>
        <ConfirmDialog open={transferring} onOpenChange={setTransferring} title="Transfer workspace ownership?"
          consequence={`Transfer ownership to ${target.name}. You will become an admin. Billing entitlements follow the new owner’s account.`}
          confirmLabel="Transfer ownership" pendingLabel="Transferring…" destructive onConfirm={async () => {
            await transfer({ businessId, memberId: target._id })
            setSelected(undefined)
          }} />
        {removing === target._id && <ConfirmDialog open onOpenChange={open => { if (!open) setRemoving(undefined) }}
          title={`Remove ${target.name}?`}
          consequence={`${target.name} will lose access to this workspace.`}
          confirmLabel="Remove member" pendingLabel="Removing…" destructive onConfirm={async () => {
            await remove({ businessId, memberId: target._id })
            setRemoving(undefined)
            setSelected(undefined)
          }} />}
      </section>}

    {showInvite && <InviteDialog owner={owner} branches={branches} onClose={() => setShowInvite(false)} />}

    {showRoles && <section id="role-permissions" className={panel}>
      <PanelHeading title="Role permissions" description="What each role can do in this workspace."
        actions={<Button variant="ghost" size="sm" onClick={() => setShowRoles(false)}>Close</Button>} />
      <div className={tableWrap}>
        <table role="table" data-responsive-table className="w-full text-sm whitespace-nowrap">
          <thead role="rowgroup"><tr role="row" className={headRow}>
            <th role="columnheader" scope="col" className={th}>Permission</th>
            {ROLES.map(role => <th role="columnheader" scope="col" className={cn(th, "text-center")} key={role}>{ROLE_LABELS[role]}</th>)}
          </tr></thead>
          <tbody role="rowgroup">{PERMISSIONS.map(permission => <tr role="row" className={row} key={permission}>
            <th role="rowheader" scope="row" data-card-title className={cn(td, "py-2.5 text-left font-normal")}>{permission.replace(".", " · ")}</th>
            {ROLES.map(role => <td role="cell" key={role} data-label={ROLE_LABELS[role]} className={cn(td, "py-2.5 text-center")}>
              {can(role, permission)
                ? <><IconCheck aria-hidden className="mx-auto size-4 text-primary max-md:mx-0" /><span className="sr-only">Yes</span></>
                : <span className="text-muted-foreground">—</span>}
            </td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </section>}

    <section className="flex flex-wrap items-center gap-3 rounded-xl border border-edge bg-card px-4 py-3">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
        <IconShieldLock className="size-4.5" stroke={1.75} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-medium">Give everyone the right access</h2>
        <p className="text-sm text-muted-foreground">Choose a role for each teammate. You can update their access at any time.</p>
      </div>
      <Button size="md" variant="ghost" className="text-primary hover:text-primary" aria-expanded={showRoles}
        onClick={() => {
          setShowRoles(true)
          requestAnimationFrame(() => document.getElementById("role-permissions")?.scrollIntoView({ behavior: "smooth", block: "start" }))
        }}>
        View roles <IconArrowRight aria-hidden />
      </Button>
    </section>
  </>
}

