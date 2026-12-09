"use client"

import { selectClassName } from "@/components/dashboard/kit"
import { Checkbox } from "@/components/ui/checkbox"
import { ListSkeleton } from "@/components/dashboard/kit/states"

import { useState, type FormEvent } from "react"
import { useMutation } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { PageBody, PageHeader, useRunAction, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"

type Policy = FunctionReturnType<typeof api.inbox.workflow.assignmentPolicy>

export function AssignmentSettings({ embedded = false }: { embedded?: boolean }) {
  const { businessId, can } = useWorkspace()
  const allowed = can("settings.manage")
  const policy = useWorkspaceQuery(api.inbox.workflow.assignmentPolicy, allowed ? {} : "skip")
  if (embedded) return policy ? <AssignmentForm key={JSON.stringify([businessId, policy.mode, policy.memberUserIds])} policy={policy} /> : <ListSkeleton label="Loading assignment settings…" />
  return (
    <PageBody>
      <PageHeader title="Messaging preferences" />
      {!allowed ? <p>You need workspace settings access to manage Inbox assignment.</p>
        : policy ? <AssignmentForm key={JSON.stringify([businessId, policy.mode, policy.memberUserIds])} policy={policy} />
          : <ListSkeleton label="Loading assignment settings…" />}
    </PageBody>
  )
}

function AssignmentForm({ policy }: { policy: Policy }) {
  const { businessId } = useWorkspace()
  const update = useMutation(api.inbox.workflow.setAssignmentPolicy)
  const run = useRunAction()
  const [mode, setMode] = useState(policy.mode)
  const [ids, setIds] = useState(policy.memberUserIds.filter(id => policy.members.some(member => member.value === id)))
  const [busy, setBusy] = useState(false)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      if (await run(() => update({ businessId, mode, memberUserIds: mode === "round_robin" ? ids : [] })) !== undefined)
        toast.success("Inbox assignment settings saved")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="grid max-w-xl gap-4 rounded-xl border border-edge bg-card p-4 sm:p-5" onSubmit={save}>
      <div>
        <h2 className="text-base font-medium tracking-tight">Inbox auto-assignment</h2>
        <p className="text-sm text-muted-foreground">Assign unassigned conversations when a customer message comes in.</p>
      </div>
      <label className="grid gap-1.5 text-sm"><span className="font-medium">Assignment rule</span>
        <select className={selectClassName} disabled={busy}
          value={mode} onChange={event => setMode(event.target.value as Policy["mode"])}>
          <option value="none">Leave unassigned</option>
          <option value="round_robin">Round robin</option>
          <option value="branch">By branch</option>
        </select>
      </label>
      {mode === "round_robin" && (
        <fieldset className="grid gap-2 text-sm">
          <legend className="mb-1 font-medium">Team members in the rotation</legend>
          {policy.members.map(member => (
            <label className="flex items-center gap-2 rounded-lg border border-edge bg-card px-3 py-2 has-data-checked:border-primary/40 has-data-checked:bg-primary/5" key={member.value}>
              <Checkbox checked={ids.includes(member.value)} disabled={busy} onCheckedChange={checked => {
                setIds(current => checked ? [...current, member.value] : current.filter(id => id !== member.value))
              }} />
              {member.label}
            </label>
          ))}
        </fieldset>
      )}
      {mode === "branch" && <p className="text-sm text-muted-foreground">Rotate among team members who can manage the Inbox in the conversation’s branch.</p>}
      <div><Button type="submit" className="w-fit" loading={busy} disabled={mode === "round_robin" && !ids.length}>Save assignment rule</Button></div>
    </form>
  )
}