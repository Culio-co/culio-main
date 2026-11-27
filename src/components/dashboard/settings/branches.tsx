"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { ListSkeleton } from "@/components/dashboard/kit/states"

import { useState } from "react"
import { useMutation } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { ConfirmDialog, PageHeader, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { field, SaveForm, selectClass, TextField } from "./forms"

type BranchData = FunctionReturnType<typeof api.workspace.branchSettings.list>
type Branch = BranchData["branches"][number]
const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

export function BranchSettings() {
  const { businessId } = useWorkspace()
  const data = useWorkspaceQuery(api.workspace.branchSettings.list, {})
  return <div className="space-y-4">
    <PageHeader title="Branches" />
    {data ? <BranchEditor key={businessId} data={data} /> : <ListSkeleton label="Loading branches…" />}
  </div>
}

function BranchEditor({ data }: { data: BranchData }) {
  const [selection, setSelection] = useState<Id<"branches"> | "new">()
  const selected = selection === "new" ? undefined : data.branches.find(branch => branch._id === selection) ?? data.branches[0]
  return <>
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2 text-sm">Branch
        <select className={selectClass} value={selection === "new" ? "new" : selected?._id ?? "new"}
          onChange={event => setSelection(event.target.value as Id<"branches"> | "new")}>
          {data.branches.map(branch => <option key={branch._id} value={branch._id}>{branch.name}{branch.isDefault ? " (main)" : ""}</option>)}
          <option value="new">Add a branch</option>
        </select>
      </label>
      {selection !== "new" && <Button variant="outline" onClick={() => setSelection("new")}>Add branch</Button>}
    </div>
    <BranchForm key={selected?._id ?? "new"} data={data} branch={selected} onSaved={setSelection} onArchived={() => setSelection(undefined)} />
  </>
}

function BranchForm({ data, branch, onSaved, onArchived }: {
  data: BranchData; branch?: Branch; onSaved: (id: Id<"branches">) => void; onArchived: () => void
}) {
  const { businessId } = useWorkspace()
  const save = useMutation(api.workspace.branchSettings.save)
  const archive = useMutation(api.workspace.branchSettings.archive)
  const [confirmArchive, setConfirmArchive] = useState(false)
  function senderOptions(type: "whatsapp" | "sms") {
    return data.channels.filter(row => row.type === type && (!row.branchId || row.branchId === branch?._id))
  }
  return <>
    <SaveForm label={branch ? "Save branch" : "Create branch"} success={branch ? "Branch saved." : "Branch created."}
      save={async form => onSaved(await save({
        businessId, branchId: branch?._id, name: field(form, "name"), address: field(form, "address"), phone: field(form, "phone"),
        defaultWhatsappChannelId: (field(form, "whatsapp") || undefined) as Id<"channels"> | undefined,
        defaultSmsChannelId: (field(form, "sms") || undefined) as Id<"channels"> | undefined,
        memberIds: form.getAll("member") as Id<"businessMembers">[],
        openingHours: days.map((_, day) => ({
          day, closed: form.has("closed" + day), open: field(form, "open" + day), close: field(form, "close" + day),
        })),
      }))}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Branch name" name="name" required defaultValue={branch?.name} maxLength={100} />
        <TextField label="Address" name="address" defaultValue={branch?.address} maxLength={250} />
        <TextField label="Phone number" name="phone" type="tel" defaultValue={branch?.phone} />
        {(["whatsapp", "sms"] as const).map(type => (
          <label className="grid gap-1.5 text-sm font-medium" key={type}>{type === "whatsapp" ? "Default WhatsApp sender" : "Default SMS sender"}
            <select name={type} className={selectClass}
              defaultValue={(type === "whatsapp" ? branch?.defaultWhatsappChannelId : branch?.defaultSmsChannelId) ?? ""}>
              <option value="">Workspace default</option>
              {senderOptions(type).map(row => <option value={row._id} key={row._id}>{row.displayName}</option>)}
            </select>
          </label>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Branch sender preferences are saved. Message delivery currently uses the workspace sender.</p>
      <fieldset className="space-y-2">
        <legend className="font-semibold">Opening hours</legend>
        {days.map((label, day) => {
          const hours = branch?.openingHours?.find(row => row.day === day)
          return <div key={label} className="grid grid-cols-[5.5rem_1fr_1fr] items-center gap-2 sm:max-w-lg">
            <label className="flex flex-wrap items-center gap-x-1 text-sm"><Checkbox name={"closed" + day} defaultChecked={hours?.closed ?? true} aria-label={label + " closed"} />{label}</label>
            <input className={selectClass} type="time" name={"open" + day} defaultValue={hours?.open || "09:00"} aria-label={label + " opens"} />
            <input className={selectClass} type="time" name={"close" + day} defaultValue={hours?.close || "17:00"} aria-label={label + " closes"} />
          </div>
        })}
        <p className="text-xs text-muted-foreground">Check a day to mark it closed.</p>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-2 font-semibold">Assigned team members</legend>
        {data.members.map(member => <label className="flex items-center gap-2 text-sm" key={member._id}>
          <Checkbox name="member" value={member._id} defaultChecked={!!branch && member.branchIds.includes(branch._id)} />
          {member.name || member.email}
        </label>)}
      </fieldset>
    </SaveForm>
    {branch && !branch.isDefault && <>
      <Button variant="outline" onClick={() => setConfirmArchive(true)}>Archive branch</Button>
      <ConfirmDialog open={confirmArchive} onOpenChange={setConfirmArchive} title="Archive this branch?"
        consequence="The branch will be removed from active settings. Its past activity will remain available."
        confirmLabel="Archive branch" destructive onConfirm={async () => {
          await archive({ businessId, branchId: branch._id })
          onArchived()
        }} />
    </>}
  </>
}
