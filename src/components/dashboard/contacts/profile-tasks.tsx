"use client"


import { useState, type FormEvent } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import type { Doc } from "../../../../convex/_generated/dataModel"
import { addDays, dayKey, isDayKey, parseClock, zonedTimeToEpoch } from "../../../../convex/lib/time"
import {
  ButtonSkeleton,
  ConfirmDialog,
  LineSkeleton,
  RelativeTime,
  RowsSkeleton,
  useRunAction,
  useWorkspace,
  useWorkspacePaginatedQuery,
} from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog"
import type { ContactOptions } from "./filters"
import { Panel, SelectField, type Profile } from "./profile-details"

type Members = ContactOptions["members"]

export function ScheduleFollowUp({
  profile,
  members,
  onClose,
}: {
  profile: Profile
  members: Members
  onClose: () => void
}) {
  const { businessId, business, member } = useWorkspace()
  const create = useMutation(api.tasks.mutations.create)
  const run = useRunAction()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [defaultDay] = useState(() => addDays(dayKey(Date.now(), business.timezone), 1))
  const people = {
    [member.userId]: member.name,
    ...Object.fromEntries(members.map((person) => [person.userId, person.name])),
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const data = new FormData(event.currentTarget)
    const date = String(data.get("date") ?? "")
    const time = String(data.get("time") ?? "")
    if (!isDayKey(date) || !/^\d{2}:\d{2}$/.test(time)) {
      setError("Enter a valid date and time.")
      return
    }
    const dueAt = zonedTimeToEpoch(date, parseClock(time), business.timezone)
    if (dueAt <= Date.now()) {
      setError("Choose a follow-up time in the future.")
      return
    }
    setSaving(true)
    setError("")
    try {
      const result = await run(() =>
        create({
          businessId,
          contactId: profile.contact._id,
          conversationId: profile.conversationId ?? undefined,
          type: "follow_up",
          title: String(data.get("title")),
          note: String(data.get("note")),
          assigneeUserId: String(data.get("assignee")),
          dueAt,
        }),
      )
      if (result !== undefined) {
        toast.success("Follow-up scheduled")
        onClose()
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" showCloseButton={!saving}
        render={<form onSubmit={save} />}
        footer={
          <DialogFooter>
            <Button size="md" type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button size="md" loading={saving} loadingText="Scheduling…" type="submit">
              Schedule follow-up
            </Button>
          </DialogFooter>
        }
      >
        <DialogTitle>Schedule follow-up</DialogTitle>
        <DialogDescription>
          The due date and time use {business.timezone.replaceAll("_", " ")}.
        </DialogDescription>
        <div className="grid gap-4">
          <label className="grid gap-1.5 text-sm">
            Title
            <Input required name="title" maxLength={160} defaultValue="Follow up with contact" />
          </label>
          <SelectField
            name="assignee"
            label="Assignee"
            choices={people}
            current={member.userId}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm">
              Due date
              <DatePicker name="date" defaultValue={defaultDay} required />
            </label>
            <label className="grid gap-1.5 text-sm">
              Due time
              <Input type="time" name="time" defaultValue="09:00" required />
            </label>
          </div>
          <label className="grid gap-1.5 text-sm">
            Note
            <Textarea name="note" maxLength={5000} />
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function NotesAndTasks({
  profile,
  members,
  onSchedule,
}: {
  profile: Profile
  members: Members
  onSchedule: () => void
}) {
  const { businessId, business, can } = useWorkspace()
  const add = useMutation(api.contacts.mutations.addNote)
  const remove = useMutation(api.contacts.mutations.deleteNote)
  const complete = useMutation(api.tasks.mutations.complete)
  const reassign = useMutation(api.tasks.mutations.reassign)
  const run = useRunAction()
  const [deleting, setDeleting] = useState<Doc<"contactNotes">>()
  const [editingTask, setEditingTask] = useState<Doc<"tasks">>()
  const [note, setNote] = useState("")
  const [adding, setAdding] = useState(false)
  const [taskBusy, setTaskBusy] = useState(false)
  const contactId = profile.contact._id
  const {
    results: tasks,
    status,
    loadMore,
  } = useWorkspacePaginatedQuery(api.contacts.profile.tasks, { contactId }, 20)
  const people = Object.fromEntries(members.map((member) => [member.userId, member.name]))
  const canEdit = can("contacts.edit")
  const formatDate = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: business.timezone,
  })

  async function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!note.trim() || adding) return
    setAdding(true)
    try {
      const result = await run(() => add({ businessId, contactId, body: note }))
      if (result !== undefined) {
        setNote("")
        toast.success("Note added")
      }
    } finally {
      setAdding(false)
    }
  }

  async function saveAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingTask || taskBusy) return
    const taskId = editingTask._id
    const assigneeUserId = String(new FormData(event.currentTarget).get("assignee"))
    setTaskBusy(true)
    try {
      const result = await run(() => reassign({ businessId, taskId, assigneeUserId }))
      if (result !== undefined) {
        toast.success("Task reassigned")
        setEditingTask(undefined)
      }
    } finally {
      setTaskBusy(false)
    }
  }

  return (
    <div className="grid gap-4">
      <Panel title="Notes">
        {canEdit && (
          <form className="grid gap-2" onSubmit={addNote}>
            <label className="grid gap-1.5 text-sm">
              New note
              <Textarea
                value={note}
                maxLength={10000}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
            <Button size="md" type="submit" className="w-fit" loading={adding} loadingText="Adding…" disabled={!note.trim() || adding}>
              Add note
            </Button>
          </form>
        )}
        {profile.notes.length ? (
          <ul className="divide-y">
            {profile.notes.map((item) => (
              <li key={item._id} className="grid gap-2 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>
                    {people[item.authorUserId] ?? "Team member"} · <RelativeTime at={item.createdAt} />
                  </span>
                  {canEdit && (
                    <Button
                      variant="ghost"
                      size="xs"
                      className="ml-auto"
                      onClick={() => setDeleting(item)}
                    >
                      Delete note
                    </Button>
                  )}
                </div>
                <p className="whitespace-pre-wrap break-words">{item.body}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No notes yet.</p>
        )}
      </Panel>
      <Panel
        title="Tasks"
        action={
          canEdit && (
            <Button size="md" variant="outline" onClick={onSchedule}>
              Schedule follow-up
            </Button>
          )
        }
      >
        {tasks.length ? (
          <ul className="divide-y">
            {tasks.map((task) => (
              <li
                key={task._id}
                className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm"
              >
                <div className="grid gap-1">
                  <p className="font-medium">{task.title}</p>
                  <p className="text-muted-foreground">
                    {task.status === "done" ? "Completed" : `Due ${formatDate.format(task.dueAt)}`} ·{" "}
                    {people[task.assigneeUserId] ?? "Inactive member"}
                  </p>
                  {task.note && <p className="whitespace-pre-wrap break-words">{task.note}</p>}
                </div>
                {canEdit && task.status === "open" && (
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setEditingTask(task)}>
                      Reassign
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        const result = await run(() => complete({ businessId, taskId: task._id }))
                        if (result !== undefined) toast.success("Task completed")
                      }}
                    >
                      Mark complete
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          status === "LoadingFirstPage" ? (
            <ul className="divide-y">
              <RowsSkeleton label="Loading tasks…" as="li" rows={2} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm">
                {(index) => (
                  <>
                    <div className="grid gap-1">
                      <LineSkeleton className="font-medium" bar={index ? "w-36" : "w-48"} />
                      <LineSkeleton bar="w-56" />
                    </div>
                    {canEdit && <span className="flex gap-2"><ButtonSkeleton size="sm" className="w-20" /><ButtonSkeleton size="sm" className="w-28" /></span>}
                  </>
                )}
              </RowsSkeleton>
            </ul>
          )
            : <p role="status" className="text-sm text-muted-foreground">No tasks yet.</p>
        )}
        {(status === "CanLoadMore" || status === "LoadingMore") && (
          <Button size="md"
            variant="outline"
            className="w-fit"
            disabled={status === "LoadingMore"}
            onClick={() => loadMore(20)}
          >
            Load more tasks
          </Button>
        )}
      </Panel>
      {deleting && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setDeleting(undefined)
          }}
          title="Delete this note?"
          consequence="The note will be removed from this contact."
          confirmLabel="Delete note" pendingLabel="Deleting…"
          destructive
          onConfirm={async () => {
            await remove({ businessId, contactId, noteId: deleting._id })
            toast.success("Note deleted")
          }}
        />
      )}
      {editingTask && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !taskBusy) setEditingTask(undefined)
          }}
        >
          <DialogContent
            showCloseButton={!taskBusy}
            render={<form onSubmit={saveAssignment} />}
            footer={
              <DialogFooter>
                <Button size="md"
                  type="button"
                  variant="outline"
                  onClick={() => setEditingTask(undefined)}
                  disabled={taskBusy}
                >
                  Cancel
                </Button>
                <Button size="md" type="submit" loading={taskBusy} loadingText="Reassigning…">
                  Reassign
                </Button>
              </DialogFooter>
            }
          >
            <DialogTitle>Reassign task</DialogTitle>
            <DialogDescription>{editingTask.title}</DialogDescription>
            <div className="grid gap-4">
              <SelectField
                name="assignee"
                label="Assignee"
                choices={people}
                current={people[editingTask.assigneeUserId] ? editingTask.assigneeUserId : undefined}
                empty="Choose a member"
                required
              />
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
