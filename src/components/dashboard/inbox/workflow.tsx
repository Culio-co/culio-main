"use client"

import { selectClassName } from "@/components/dashboard/kit"
import Link from "next/link"
import { useState, type FormEvent } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import { IconCircleCheck, IconDots, IconX } from "@tabler/icons-react"
import { api } from "../../../../convex/_generated/api"
import type { Doc, Id } from "../../../../convex/_generated/dataModel"
import { MemberPicker, RelativeTime, TagPicker, useRunAction, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { deepLinks } from "@/lib/dashboard/deep-links"
import type { ContactPanel } from "./composer"
import { FollowUpDialog, type InboxMember } from "./follow-up-dialog"

export type WorkflowAction = "assign" | "close" | "convert" | "spam" | "follow-up" | "task" | "opt-out" | "stop"
type WorkflowProps = { panel: ContactPanel; members: InboxMember[] }

export function ThreadActions({ panel, members, onOpen }: WorkflowProps & { onOpen: (action: WorkflowAction) => void }) {
  const { businessId, can } = useWorkspace()
  const { conversation, contact } = panel
  const assign = useMutation(api.inbox.mutations.assign)
  const status = useMutation(api.inbox.mutations.setStatus)
  const run = useRunAction()
  const [assigning, setAssigning] = useState(false)
  const options = conversation.assigneeUserId && !members.some(member => member.value === conversation.assigneeUserId)
    ? [...members, { value: conversation.assigneeUserId, label: "Unavailable assignee" }]
    : members
  const args = { businessId, conversationId: conversation._id }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <MemberPicker label="Assignee" emptyLabel="Unassigned" options={options} value={conversation.assigneeUserId ?? ""}
        disabled={assigning || !members.length} onChange={async value => {
          setAssigning(true)
          try {
            await run(() => assign({ ...args, assigneeUserId: value || null }))
          } finally {
            setAssigning(false)
          }
        }} />
      <DropdownMenu>
        <DropdownMenuTrigger aria-label="More actions" title="More actions" render={<Button variant="outline" size="icon-sm" />}><IconDots className="size-4" aria-hidden /></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {conversation.status !== "open" && <DropdownMenuItem onClick={() => void run(() => status({ ...args, status: "open" }))}>Reopen conversation</DropdownMenuItem>}
          {conversation.status !== "waiting_on_customer" && conversation.status !== "spam" && (
            <DropdownMenuItem onClick={() => void run(() => status({ ...args, status: "waiting_on_customer" }))}>Mark as waiting on customer</DropdownMenuItem>
          )}
          {conversation.status !== "closed" && <DropdownMenuItem onClick={() => onOpen("close")}>Close conversation</DropdownMenuItem>}
          {conversation.status !== "converted" && conversation.status !== "spam" && <DropdownMenuItem onClick={() => onOpen("convert")}>Mark as converted</DropdownMenuItem>}
          <DropdownMenuItem onClick={() => onOpen("follow-up")}>Schedule follow-up</DropdownMenuItem>
          <DropdownMenuItem render={<Link href={deepLinks.contact(contact._id)} />}>View contact</DropdownMenuItem>
          {can("settings.manage") && <DropdownMenuItem render={<Link href="/dashboard/settings/messaging" />}>Auto-assignment settings</DropdownMenuItem>}
          <DropdownMenuSeparator />
          {conversation.status !== "spam" && <DropdownMenuItem variant="destructive" onClick={() => onOpen("spam")}>Mark as spam</DropdownMenuItem>}
          <DropdownMenuItem variant="destructive" onClick={() => onOpen("opt-out")}>Opt out contact</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

const text = {
  assign: { title: "Assign conversation", description: "Choose who should handle this conversation.", label: "Save assignment" },
  close: { title: "Close conversation", description: "A new customer reply can reopen this conversation.", label: "Close conversation" },
  convert: { title: "Mark as converted", description: "Record the outcome of this conversation.", label: "Record conversion" },
  spam: { title: "Mark as spam", description: "This conversation will move to the Spam filter. You can reopen it from there.", label: "Mark as spam" },
  "opt-out": { title: "Opt out contact", description: "Choose which messages this contact should stop receiving.", label: "Opt out contact" },
  stop: { title: "Stop automation", description: "End the active automation run for this contact.", label: "Stop automation" },
} as const

function readAmount(raw: string, fractionDigits: number) {
  if (!/^\d+(\.\d+)?$/.test(raw)) return undefined
  const [whole, fraction = ""] = raw.split(".")
  if (fraction.length > fractionDigits) return undefined
  const amount = Number(whole + fraction.padEnd(fractionDigits, "0"))
  return Number.isSafeInteger(amount) ? amount : undefined
}

export function WorkflowDialog({ panel, members, action, onClose }: WorkflowProps & { action: WorkflowAction; onClose: () => void }) {
  const { business, businessId } = useWorkspace()
  const args = { businessId, conversationId: panel.conversation._id }
  const run = useRunAction()
  const assign = useMutation(api.inbox.mutations.assign)
  const close = useMutation(api.inbox.mutations.close)
  const convert = useMutation(api.inbox.mutations.markConverted)
  const spam = useMutation(api.inbox.mutations.markSpam)
  const optOut = useMutation(api.inbox.mutations.optOut)
  const stop = useMutation(api.automations.mutations.stopRun)
  const create = useMutation(api.tasks.mutations.create)
  const schedule = useMutation(api.inbox.mutations.scheduleFollowUp)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  if (action === "follow-up" || action === "task") {
    return <FollowUpDialog members={members} assignee={panel.conversation.assigneeUserId} mode={action} onClose={onClose} onSave={async fields => {
      const id = action === "follow-up"
        ? await run(() => schedule({ ...args, ...fields }))
        : await run(() => create({ ...args, ...fields, type: "task" }))
      if (id) toast.success(action === "task" ? "Task created" : "Follow-up scheduled")
      return !!id
    }} />
  }
  const labels = text[action]
  const destructive = action === "spam" || action === "opt-out" || action === "stop"

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const note = String(data.get("note") ?? "").trim() || undefined
    setError("")
    setBusy(true)
    try {
      let saved
      switch (action) {
        case "assign":
          saved = await run(() => assign({ ...args, assigneeUserId: String(data.get("assignee") ?? "") || null }))
          break
        case "close":
          saved = await run(() => close({ ...args, note }))
          break
        case "convert": {
          const raw = String(data.get("amount") ?? "").trim()
          const digits = new Intl.NumberFormat(undefined, { style: "currency", currency: business.currency }).resolvedOptions().maximumFractionDigits ?? 2
          const valueMinor = raw ? readAmount(raw, digits) : undefined
          if (raw && valueMinor === undefined) {
            setError(digits ? `Enter a non-negative value with up to ${digits} decimal places.` : "Enter a non-negative whole number.")
            return
          }
          const type = data.get("type") as Doc<"conversions">["type"]
          saved = await run(() => convert({ ...args, type, valueMinor, note }))
          break
        }
        case "spam":
          saved = await run(() => spam(args))
          break
        case "opt-out": {
          const channel = data.get("channel") as "all" | "sms" | "whatsapp"
          saved = await run(() => optOut({ ...args, channel }))
          break
        }
        case "stop": {
          const runId = panel.activeRun?._id
          saved = runId ? await run(() => stop({ businessId, runId })) : null
          break
        }
        default:
          return
      }
      if (saved !== undefined) onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
      <DialogContent
        showCloseButton={!busy}
        render={<form onSubmit={submit} />}
        footer={
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" variant={destructive ? "destructive" : "default"} loading={busy}>{labels.label}</Button>
          </DialogFooter>
        }
      >
        <DialogTitle>{labels.title}</DialogTitle>
        <DialogDescription>{labels.description}</DialogDescription>
        <div className="grid gap-3">
          {action === "assign" && (
            <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">Assignee</span>
              <select name="assignee" className={selectClassName}
                defaultValue={members.some(member => member.value === panel.conversation.assigneeUserId) ? panel.conversation.assigneeUserId ?? "" : ""}>
                <option value="">Unassigned</option>
                {members.map(member => <option key={member.value} value={member.value}>{member.label}</option>)}
              </select>
            </label>
          )}
          {action === "convert" && (
            <>
              <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">Outcome</span>
                <select name="type" className={selectClassName} defaultValue="booking">
                  <option value="booking">Booking</option><option value="quote">Quote</option><option value="sale">Sale</option><option value="visit">Visit</option><option value="other">Other</option>
                </select>
              </label>
              <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">Value in {business.currency} (optional)</span>
                <Input name="amount" inputMode="decimal" placeholder="0.00" />
              </label>
            </>
          )}
          {(action === "close" || action === "convert") && <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">{action === "close" ? "Closing note (optional)" : "Note (optional)"}</span>
            <Textarea name="note" maxLength={action === "close" ? 4096 : 5000} />
          </label>}
          {action === "opt-out" && (
            <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">Channel</span>
              <select name="channel" className={selectClassName} defaultValue={panel.conversation.lastChannel}>
                <option value="all">All channels</option><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option>
              </select>
            </label>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function ContextTools({ panel, members, onOpen }: WorkflowProps & { onOpen: (action: WorkflowAction) => void }) {
  const { businessId, can } = useWorkspace()
  const { contact, conversation, tags } = panel
  const fields = useWorkspaceQuery(api.contacts.queries.filterOptions, {})
  const update = useMutation(api.contacts.mutations.update)
  const changeTag = useMutation(api.inbox.mutations.changeTag)
  const changeTemperature = useMutation(api.inbox.mutations.setLeadTemperature)
  const run = useRunAction()
  const [tag, setTag] = useState("")
  const [busy, setBusy] = useState(false)
  const args = { businessId, conversationId: conversation._id }
  const tagOptions = fields?.tags.filter(item => !tags.some(tag => tag.id === item._id)) ?? []

  async function applyTag(id: Id<"tags">, add: boolean) {
    setBusy(true)
    try {
      const saved = await run(() => changeTag({ ...args, tagId: id, add }))
      if (saved !== undefined && add) setTag("")
    } finally {
      setBusy(false)
    }
  }

  const converting = conversation.status !== "converted" && conversation.status !== "spam"
  return (
    <>
      <section className="grid gap-2">
        <h3 className="text-sm font-medium tracking-tight">Next step</h3>
        <div className="grid gap-2.5 rounded-xl border border-primary/20 bg-primary/5 p-3">
          <div className="flex flex-wrap gap-1.5">
            <Button size="xs" variant="outline" onClick={() => onOpen("follow-up")}>Schedule follow-up</Button>
            <Button size="xs" variant="outline" onClick={() => onOpen("task")}>Create task</Button>
            {panel.activeRun && <Button size="xs" variant="outline" onClick={() => onOpen("stop")}>Stop automation</Button>}
          </div>
          {converting && <Button size="sm" className="w-full" onClick={() => onOpen("convert")}><IconCircleCheck data-icon="inline-start" aria-hidden />Mark as converted</Button>}
        </div>
      </section>
      <section className="grid gap-3">
        <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">Lead temperature</span>
          <select aria-label="Lead temperature" className={selectClassName} value={conversation.leadTemperature ?? ""}
            onChange={event => {
              const temperature = (event.target.value || null) as Doc<"conversations">["leadTemperature"] | null
              void run(() => changeTemperature({ ...args, temperature: temperature ?? null }))
            }}>
            <option value="">Use contact value{contact.leadTemperature ? ` (${contact.leadTemperature})` : ""}</option>
            <option value="hot">Hot</option><option value="warm">Warm</option><option value="cold">Cold</option>
          </select>
        </label>
        {can("contacts.edit") && <MemberPicker label="Contact owner" emptyLabel="Unassigned"
          value={contact.ownerUserId ?? ""} options={fields?.members.map(row => ({ value: row.userId, label: row.name })) ?? members}
          onChange={value => void run(() => update({ businessId, contactId: contact._id, fields: { ownerUserId: value || null } }))} />}
        <div className="flex flex-wrap items-center gap-2">
          <TagPicker label="Add tag" value={tag} options={tagOptions.map(row => ({ value: row._id, label: row.name }))}
            disabled={busy || !tagOptions.length} onChange={setTag} />
          <Button size="sm" variant="outline" disabled={busy || !tag} onClick={() => void applyTag(tag as Id<"tags">, true)}>Add</Button>
        </div>
        {tags.length > 0 && <ul aria-label="Contact tags" className="flex flex-wrap gap-1.5">
          {tags.map(item => (
            <li key={item.id} className="inline-flex h-6 items-center gap-1 rounded-md bg-orange-50 pr-0.5 pl-2 text-xs font-medium text-orange-700 ring-1 ring-orange-600/15 ring-inset dark:bg-orange-500/10 dark:text-orange-300 dark:ring-orange-400/20">
              {item.name}
              <button type="button" aria-label={`Remove tag ${item.name}`} disabled={busy}
                className="grid size-5 cursor-pointer place-items-center rounded hover:bg-orange-600/10 hover:text-destructive disabled:opacity-50" onClick={() => void applyTag(item.id, false)}>
                <IconX className="size-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>}
      </section>
    </>
  )
}

export function OpenTasks({ tasks }: { tasks: ContactPanel["tasks"] }) {
  const { businessId } = useWorkspace()
  const complete = useMutation(api.tasks.mutations.complete)
  const run = useRunAction()
  const [pending, setPending] = useState<Id<"tasks">>()
  if (!tasks.length) return null
  return (
    <section>
      <h3 className="mb-2 text-sm font-medium tracking-tight">Open tasks</h3>
      <ul className="divide-y divide-edge">
        {tasks.slice(0, 5).map(task => (
          <li key={task._id} className="flex items-start justify-between gap-2 py-2">
            <div className="min-w-0"><p className="font-medium">{task.title}</p><span className="text-xs text-muted-foreground"><RelativeTime at={task.dueAt} /></span></div>
            <Button size="xs" variant="outline" disabled={!!pending} aria-label={`Complete task ${task.title}`} onClick={async () => {
              setPending(task._id)
              try {
                await run(() => complete({ businessId, taskId: task._id }))
              } finally {
                setPending(undefined)
              }
            }}>Complete</Button>
          </li>
        ))}
      </ul>
    </section>
  )
}