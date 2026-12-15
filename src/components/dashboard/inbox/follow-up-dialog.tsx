"use client"

import { useState, type FormEvent } from "react"
import { addDays, dayKey, isDayKey, parseClock, zonedTimeToEpoch } from "../../../../convex/lib/time"
import { MemberPicker, useWorkspace } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

export type InboxMember = { value: string; label: string }
export type FollowUpFields = { title: string; dueAt: number; assigneeUserId: string; note?: string }

export function FollowUpDialog({
  members, mode, onClose, onSave,
}: {
  members: InboxMember[]
  mode: "follow-up" | "send" | "task"
  onClose: () => void
  onSave: (fields: FollowUpFields) => Promise<boolean>
}) {
  const { business, member, now } = useWorkspace()
  const [defaultDay] = useState(() => addDays(dayKey(now, business.timezone), 1))
  const [owner, setOwner] = useState(member.userId)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const heading = mode === "task" ? "Create task" : mode === "send" ? "Send and schedule follow-up" : "Schedule follow-up"

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const day = String(form.get("date") ?? "")
    const clock = String(form.get("time") ?? "")
    const title = String(form.get("title") ?? "").trim()
    if (!title || !owner || !isDayKey(day) || !/^\d{2}:\d{2}$/.test(clock)) {
      setError("Enter a title, assignee, date, and time.")
      return
    }
    const dueAt = zonedTimeToEpoch(day, parseClock(clock), business.timezone)
    if (dueAt <= Date.now()) {
      setError("Choose a time in the future.")
      return
    }
    setBusy(true)
    setError("")
    try {
      if (await onSave({ title, dueAt, assigneeUserId: owner, note: String(form.get("note") ?? "").trim() || undefined })) onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" showCloseButton={!busy}
        render={<form onSubmit={submit} />}
        footer={
          <DialogFooter>
            <Button size="md" type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
            <Button size="md" type="submit" loading={busy} loadingText={mode === "task" ? "Creating…" : mode === "send" ? "Sending…" : "Scheduling…"}>{heading}</Button>
          </DialogFooter>
        }
      >
        <DialogTitle>{heading}</DialogTitle>
        <DialogDescription>The date and time use {business.timezone.replaceAll("_", " ")}.</DialogDescription>
        <div className="grid gap-3">
          <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">Title</span>
            <Input name="title" maxLength={160} required defaultValue={mode === "task" ? "" : "Follow up with contact"} />
          </label>
          <MemberPicker label="Assignee" value={owner} options={members} onChange={setOwner} disabled={busy} />
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">Due date</span><DatePicker required name="date" defaultValue={defaultDay} /></label>
            <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">Due time</span><Input required name="time" type="time" defaultValue="09:00" /></label>
          </div>
          <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">Note</span><Textarea name="note" maxLength={5000} /></label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
      </DialogContent>
    </Dialog>
  )
}