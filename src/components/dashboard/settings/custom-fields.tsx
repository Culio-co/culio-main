"use client"

import { Skeleton } from "@/components/ui/skeleton"

import { useState } from "react"
import { useMutation } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import type { Doc, Id } from "../../../../convex/_generated/dataModel"
import { ConfirmDialog, FeatureGate, LineSkeleton, PageBody, PageHeader, Pill, RowsSkeleton, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { field, panel, PanelHeading, SaveForm, selectClass, TextField } from "./forms"

const types = { text: "Text", number: "Number", date: "Date", select: "Select list", boolean: "Yes / No" }
type Field = Doc<"customFields">

export function CustomFieldSettings() {
  return <PageBody>
    <PageHeader title="Custom fields" description="Store the extra details you track about each contact." />
    <FeatureGate feature="custom_fields" label="Custom fields"><Editor /></FeatureGate>
  </PageBody>
}

function Editor() {
  const { businessId, business } = useWorkspace()
  const rows = useWorkspaceQuery(api.workspace.customFields.list, {})
  const [editing, setEditing] = useState<Id<"customFields"> | "new">()
  const [remove, setRemove] = useState<Field>()
  const archive = useMutation(api.workspace.customFields.archive)
  const current = rows?.find(row => row._id === editing && row.archivedAt === undefined)
  const locked = business.deletionRequestedAt !== undefined
  return <div className="grid gap-5">
    <section className={panel}>
      <PanelHeading title="Contact fields" description="Fields appear on every contact profile and in imports."
        actions={!locked && <Button size="md" onClick={() => setEditing("new")}>Create custom field</Button>} />
      {!rows ? <ul className="divide-y divide-edge rounded-xl border border-edge">
        <RowsSkeleton as="li" label="Loading custom fields…" className="flex items-center justify-between gap-3 px-3.5 py-3">
          {row => <>
            <span className="grid gap-0.5"><LineSkeleton className="text-sm font-medium" bar={row % 2 ? "w-24" : "w-32"} /><LineSkeleton className="text-xs" bar="w-36" /></span>
            {!locked && <span className="flex gap-2"><Skeleton className="h-7 w-12 rounded-lg" /><Skeleton className="h-7 w-16 rounded-lg" /></span>}
          </>}
        </RowsSkeleton>
      </ul> : !rows.length ? <p className="rounded-xl border border-dashed border-edge px-4 py-6 text-center text-sm text-muted-foreground">No custom fields yet.</p> : (
        <ul className="divide-y divide-edge rounded-xl border border-edge">
          {rows.map(row => <li key={row._id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
            <div className="grid min-w-0 gap-0.5">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium">{row.label}{row.archivedAt !== undefined && <Pill>Archived</Pill>}</p>
              <p className="text-xs text-muted-foreground">{types[row.type]} · <code className="rounded bg-muted px-1 py-px font-mono">{row.key}</code></p>
            </div>
            {row.archivedAt === undefined && !locked && <div className="flex gap-2">
              <Button variant="outline" size="sm" aria-label={"Edit " + row.label} onClick={() => setEditing(row._id)}>Edit</Button>
              <Button variant="ghost" size="sm" aria-label={"Archive " + row.label} onClick={() => setRemove(row)}>Archive</Button>
            </div>}
          </li>)}
        </ul>
      )}
    </section>
    {!locked && (editing === "new" || current) && <FieldForm key={editing} current={current} close={() => setEditing(undefined)} />}
    {remove && <ConfirmDialog open onOpenChange={open => { if (!open) setRemove(undefined) }}
      title={"Archive " + remove.label + "?"}
      consequence="This hides the field from new edits and mappings. Existing contact values are retained."
      confirmLabel="Archive field" pendingLabel="Archiving…" destructive onConfirm={async () => {
        await archive({ businessId, fieldId: remove._id })
        if (editing === remove._id) setEditing(undefined)
      }} />}
  </div>
}

function FieldForm({ current, close }: { current?: Field; close: () => void }) {
  const { businessId } = useWorkspace()
  const create = useMutation(api.workspace.customFields.create)
  const update = useMutation(api.workspace.customFields.update)
  const [type, setType] = useState<Field["type"]>(current?.type ?? "text")
  return <SaveForm label={current ? "Save field" : "Create field"} pendingLabel={current ? "Saving…" : "Creating…"} success={current ? "Field updated." : "Field created."} save={async data => {
    const label = field(data, "label")
    const options = type === "select" ? field(data, "options").split(/\r?\n/) : undefined
    if (current) await update({ businessId, fieldId: current._id, label, options })
    else await create({ businessId, label, key: field(data, "key"), type, options })
    close()
  }} title={current ? "Edit custom field" : "New custom field"}
    actions={<Button type="button" variant="ghost" size="sm" onClick={close}>Cancel</Button>}>
    <TextField name="label" label="Field label" defaultValue={current?.label} required maxLength={80} />
    {current ? <p className="text-sm text-muted-foreground">Key <code className="rounded bg-muted px-1 py-px font-mono text-foreground">{current.key}</code> · {types[current.type]}</p> : <>
      <TextField name="key" label="Field key" placeholder="preferred_style" required maxLength={64} pattern="[A-Za-z_][A-Za-z0-9_]*" />
      <p className="text-xs text-muted-foreground">The key and type stay fixed after creation.</p>
      <label className="grid gap-1.5 text-sm font-medium">Field type
        <select aria-label="Field type" className={selectClass} value={type} onChange={event => setType(event.target.value as Field["type"])}>
          {Object.entries(types).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </label>
    </>}
    {type === "select" && <label className="grid gap-1.5 text-sm font-medium">Choices, one per line
      <Textarea className="font-normal" name="options" required defaultValue={current?.options?.join("\n")} />
    </label>}
  </SaveForm>
}
