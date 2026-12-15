"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { useState } from "react"
import { useMutation } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { ConfirmDialog, LineSkeleton, loadingFormClassName, PageBody, PageHeader, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { dangerPanel, field, FormSection, PanelHeading, SaveForm, selectClass, TextField } from "./forms"

type BranchData = FunctionReturnType<typeof api.workspace.branchSettings.list>
type Branch = BranchData["branches"][number]
const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

export function BranchSettings() {
  const { businessId } = useWorkspace()
  const data = useWorkspaceQuery(api.workspace.branchSettings.list, {})
  return <PageBody>
    <PageHeader title="Branches" description="Locations, opening hours, and who works where." />
    {/* Until the branches arrive, the editor shows with bars in place of its controls. */}
    <BranchEditor key={`${businessId}:${!data}`} data={data} />
  </PageBody>
}

function BranchEditor({ data }: { data?: BranchData }) {
  const [selection, setSelection] = useState<Id<"branches"> | "new">()
  const selected = selection === "new" ? undefined : data?.branches.find(branch => branch._id === selection) ?? data?.branches[0]
  return <>
    <div className={cn("flex flex-wrap items-center gap-2", !data && loadingFormClassName)} inert={!data}>
      <label className="flex items-center gap-2 text-sm text-muted-foreground">Branch
        <select className={cn(selectClass, "text-foreground")} value={selection === "new" ? "new" : selected?._id ?? "new"}
          onChange={event => setSelection(event.target.value as Id<"branches"> | "new")}>
          {data?.branches.map(branch => <option key={branch._id} value={branch._id}>{branch.name}{branch.isDefault ? " (main)" : ""}</option>)}
          <option value="new">Add a branch</option>
        </select>
      </label>
      {selection !== "new" && <Button size="md" variant="outline" onClick={() => setSelection("new")}>Add branch</Button>}
    </div>
    <BranchForm key={selected?._id ?? "new"} data={data} branch={selected} onSaved={setSelection} onArchived={() => setSelection(undefined)} />
  </>
}

function BranchForm({ data, branch, onSaved, onArchived }: {
  data?: BranchData; branch?: Branch; onSaved: (id: Id<"branches">) => void; onArchived: () => void
}) {
  const { businessId } = useWorkspace()
  const save = useMutation(api.workspace.branchSettings.save)
  const archive = useMutation(api.workspace.branchSettings.archive)
  const [confirmArchive, setConfirmArchive] = useState(false)
  function senderOptions(type: "whatsapp" | "sms") {
    return (data?.channels ?? []).filter(row => row.type === type && (!row.branchId || row.branchId === branch?._id))
  }
  return <>
    <SaveForm label={branch ? "Save branch" : "Create branch"} pendingLabel={branch ? "Saving…" : "Creating…"} success={branch ? "Branch saved." : "Branch created."}
      loading={!data}
      title={!data ? <LineSkeleton bar="w-28" /> : branch ? branch.name : "New branch"}
      description={!data ? <LineSkeleton bar="w-20" /> : branch?.isDefault ? "Main branch" : undefined}
      save={async form => onSaved(await save({
        businessId, branchId: branch?._id, name: field(form, "name"), address: field(form, "address"), phone: field(form, "phone"),
        defaultWhatsappChannelId: (field(form, "whatsapp") || undefined) as Id<"channels"> | undefined,
        defaultSmsChannelId: (field(form, "sms") || undefined) as Id<"channels"> | undefined,
        memberIds: form.getAll("member") as Id<"businessMembers">[],
        openingHours: days.map((_, day) => ({
          day, closed: form.has("closed" + day), open: field(form, "open" + day), close: field(form, "close" + day),
        })),
      }))}>
      <FormSection title="Details" description="Branch sender preferences are saved. Message delivery currently uses the workspace sender.">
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
      </FormSection>
      <FormSection title="Opening hours" description="Check a day to mark it closed.">
      <fieldset className="grid gap-2">
        <legend className="sr-only">Opening hours</legend>
        {days.map((label, day) => {
          const hours = branch?.openingHours?.find(row => row.day === day)
          return <div key={label} className="grid grid-cols-[6.5rem_1fr_1fr] items-center gap-2 sm:max-w-lg">
            <label className="flex flex-wrap items-center gap-x-1.5 text-sm font-medium"><Checkbox name={"closed" + day} defaultChecked={hours?.closed ?? true} aria-label={label + " closed"} />{label}</label>
            <Input className="h-9" type="time" name={"open" + day} defaultValue={hours?.open || "09:00"} aria-label={label + " opens"} />
            <Input className="h-9" type="time" name={"close" + day} defaultValue={hours?.close || "17:00"} aria-label={label + " closes"} />
          </div>
        })}
      </fieldset>
      </FormSection>
      <FormSection title="Assigned team members" description="Who works at this branch.">
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">Assigned team members</legend>
        {!data && <span className="flex items-center gap-2 rounded-lg border border-edge bg-card px-2.5 py-1.5 text-sm">
          <Checkbox disabled /><LineSkeleton bar="w-24" />
        </span>}
        {data?.members.map(member => <label key={member._id}
          className="flex cursor-pointer items-center gap-2 rounded-lg border border-edge bg-card px-2.5 py-1.5 text-sm has-checked:border-primary/40 has-checked:bg-primary/5">
          <Checkbox name="member" value={member._id} defaultChecked={!!branch && member.branchIds.includes(branch._id)} />
          {member.name || member.email}
        </label>)}
      </fieldset>
      </FormSection>
    </SaveForm>
    {branch && !branch.isDefault && <>
      <section className={dangerPanel}>
        <PanelHeading title="Archive branch" description="Remove this branch from active settings. Its past activity stays available."
          actions={<Button size="md" variant="outline" className="text-destructive hover:text-destructive" onClick={() => setConfirmArchive(true)}>Archive branch</Button>} />
      </section>
      <ConfirmDialog open={confirmArchive} onOpenChange={setConfirmArchive} title="Archive this branch?"
        consequence="The branch will be removed from active settings. Its past activity will remain available."
        confirmLabel="Archive branch" pendingLabel="Archiving…" destructive onConfirm={async () => {
          await archive({ businessId, branchId: branch._id })
          onArchived()
        }} />
    </>}
  </>
}
