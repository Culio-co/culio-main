"use client"

import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import { IconArrowRight, IconSparkles } from "@tabler/icons-react"
import { api } from "../../../../convex/_generated/api"
import { useRunAction, useWorkspace } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { inboxHelperEvent, leadDetails, type InboxHelperResult, type InboxHelperTask, type LeadDetails } from "@/lib/inbox-smart-helper"
import type { ContactPanel } from "./composer"

const taskLabels: Record<InboxHelperTask, string> = {
  reply: "Suggest a reply",
  summary: "Summarise conversation",
  extract: "Extract lead details",
  recommend: "Recommend next action",
}

const actionLabels = {
  follow_up: "Schedule follow-up",
  convert: "Mark as converted",
  template: "Choose an approved template",
  none: "No action recommended",
}
type Action = Exclude<keyof typeof actionLabels, "none">

const leadFields = [
  { key: "firstName", label: "First name", maxLength: 80 },
  { key: "lastName", label: "Last name", maxLength: 80 },
  { key: "preferredService", label: "Preferred service", maxLength: 160 },
  { key: "leadDate", label: "Requested date", maxLength: 10 },
  { key: "leadBudget", label: "Budget", maxLength: 100 },
] as const

const fallback = "The smart helper couldn’t finish. Try again."

async function readResult(response: Response, task: InboxHelperTask, onDraft: (text: string) => void) {
  if (!response.ok) {
    const body: { error?: unknown } | undefined = await response.json().catch(() => undefined)
    throw new Error(typeof body?.error === "string" ? body.error : fallback)
  }
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader()
  if (!reader) throw new Error(fallback)
  let buffer = ""
  let draft = ""
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) throw new Error(fallback)
      buffer += value
      const lines = buffer.split("\n")
      buffer = lines.pop() ?? ""
      for (const line of lines) {
        const event = inboxHelperEvent.parse(JSON.parse(line))
        if (event.type === "error") throw new Error(event.message)
        if (event.type === "done") {
          if (event.result.task !== task) throw new Error(fallback)
          return event.result
        }
        draft += event.text
        onDraft(draft)
      }
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}

type HelperProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  finalFocus: RefObject<HTMLElement | null>
  panel: ContactPanel
  onInsertReply?: (text: string) => void
  actions: Partial<Record<Action, () => void>>
}

export function InboxSmartHelper({ open, onOpenChange, finalFocus, ...props }: HelperProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="md:max-w-xl" finalFocus={() => finalFocus.current ?? false}>
        <DialogTitle className="flex items-center gap-2"><IconSparkles className="size-5 text-primary" aria-hidden />Inbox smart helper</DialogTitle>
        <DialogDescription>Uses recent customer-facing messages. Review suggestions before using them.</DialogDescription>
        {open && <HelperContent {...props} onApplied={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function HelperContent({ panel, onInsertReply, actions, onApplied }: Pick<HelperProps, "panel" | "onInsertReply" | "actions"> & {
  onApplied: () => void
}) {
  const { businessId, can } = useWorkspace()
  const [task, setTask] = useState<InboxHelperTask>()
  const [draft, setDraft] = useState("")
  const [result, setResult] = useState<InboxHelperResult>()
  const [error, setError] = useState("")
  const [remaining, setRemaining] = useState<number>()
  const [busy, setBusy] = useState(false)
  const pending = useRef<AbortController | null>(null)

  useEffect(() => () => {
    pending.current?.abort()
    pending.current = null
  }, [])

  async function generate(next: InboxHelperTask) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setTask(next)
    setBusy(true)
    setDraft("")
    setResult(undefined)
    setError("")
    try {
      const response = await fetch("/api/dashboard/ai/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId, conversationId: panel.conversation._id, task: next }),
        signal: controller.signal,
      })
      const quota = response.headers.get("X-Culio-AI-Remaining")
      if (quota !== null && /^\d+$/.test(quota)) setRemaining(Number(quota))
      if (response.status === 429) setRemaining(0)
      const output = await readResult(response, next, setDraft)
      if (!controller.signal.aborted) setResult(output)
    } catch (cause) {
      if (!controller.signal.aborted) {
        setDraft("")
        setError(cause instanceof Error && cause.name === "Error" ? cause.message : fallback)
      }
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setBusy(false)
      }
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2">
        {Object.entries(taskLabels).map(([key, label]) => (
          <Button size="md" type="button" key={key} variant="outline" aria-pressed={task === key} disabled={busy} loading={busy && task === key} loadingText="Generating…"
            className="justify-start rounded-xl aria-pressed:border-primary/40 aria-pressed:bg-primary/5 aria-pressed:text-primary"
            onClick={() => void generate(key as InboxHelperTask)}>
            {label}
          </Button>
        ))}
      </div>
      {remaining !== undefined && <p className="text-xs text-muted-foreground">{remaining} {remaining === 1 ? "request" : "requests"} left in your 24-hour limit.</p>}
      {busy && <p role="status" className="text-sm text-muted-foreground">Preparing suggestion…</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {busy && draft && <p className="rounded-xl bg-muted/50 p-3 text-sm whitespace-pre-wrap break-words">{draft}</p>}
      {result?.task === "reply" && (
        <div className="grid gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3.5">
          <p className="flex items-center gap-1.5 text-sm font-medium text-primary"><IconSparkles className="size-4" aria-hidden />A little help with your reply</p>
          <p className="text-sm whitespace-pre-wrap break-words">{result.text}</p>
          {onInsertReply
            ? <Button type="button" variant="ghost" size="sm" className="justify-self-end text-primary hover:bg-primary/10 hover:text-primary" onClick={() => onInsertReply(result.text)}>
              Insert into reply <IconArrowRight data-icon="inline-end" aria-hidden />
            </Button>
            : <p className="text-sm text-muted-foreground">Free-text replies are unavailable with the current composer settings.</p>}
        </div>
      )}
      {result?.task === "summary" && <p className="rounded-xl bg-muted/50 p-3 text-sm whitespace-pre-wrap break-words">{result.text}</p>}
      {result?.task === "extract" && (
        <LeadReview contact={panel.contact} proposed={result.fields} canEdit={can("contacts.edit")} onApplied={onApplied} />
      )}
      {result?.task === "recommend" && (
        <div className="grid gap-2 rounded-xl border border-edge bg-card p-3.5">
          <h3 className="text-sm font-medium">{actionLabels[result.recommendation.action]}</h3>
          <p className="break-words text-sm text-muted-foreground">{result.recommendation.reason}</p>
          {result.recommendation.action !== "none" && actions[result.recommendation.action] && (
            <Button type="button" variant="outline" size="sm" className="w-fit" onClick={actions[result.recommendation.action]}>Open action</Button>
          )}
        </div>
      )}
    </div>
  )
}

function LeadReview({ contact, proposed, canEdit, onApplied }: {
  contact: ContactPanel["contact"]
  proposed: LeadDetails
  canEdit: boolean
  onApplied: () => void
}) {
  const { businessId } = useWorkspace()
  const run = useRunAction()
  const update = useMutation(api.contacts.mutations.update)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const fields = leadFields.filter(field => proposed[field.key] !== undefined)
  if (!fields.length) return <p className="text-sm text-muted-foreground">No lead details could be extracted.</p>

  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canEdit || busy) return
    const form = new FormData(event.currentTarget)
    const entries = fields.flatMap(({ key }) => {
      const value = String(form.get(key) ?? "").trim()
      return value && value !== contact[key] ? [[key, value]] : []
    })
    const valid = leadDetails.safeParse(Object.fromEntries(entries))
    if (!entries.length || !valid.success) {
      setError(!entries.length ? "Enter a change to apply." : "Check the proposed details before applying them.")
      return
    }

    setError("")
    setBusy(true)
    try {
      const saved = await run(() => update({ businessId, contactId: contact._id, fields: valid.data }))
      if (saved !== undefined) {
        toast.success("Lead details applied")
        onApplied()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="grid gap-3 rounded-xl border border-edge bg-card p-3.5" onSubmit={apply}>
      <h3 className="text-sm font-medium">Review proposed contact details</h3>
      {fields.map(({ key, label, maxLength }) => (
        <label key={key} className="grid gap-1.5 text-sm">
          <span className="text-muted-foreground">{label}</span>
          <Input name={key} type={key === "leadDate" ? "date" : "text"} maxLength={maxLength}
            defaultValue={proposed[key]} readOnly={!canEdit} />
          {contact[key] && <span className="break-words text-xs text-muted-foreground">Current value {contact[key]}</span>}
        </label>
      ))}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {canEdit && <Button size="md" type="submit" className="w-fit" loading={busy} loadingText="Applying…">Apply to contact</Button>}
    </form>
  )
}
