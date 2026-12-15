"use client"

import { useState, type FormEvent } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import type { Doc } from "../../../../convex/_generated/dataModel"
import { ConfirmDialog, TagChip, useRunAction, useWorkspace } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"

export function ManageTags({ onClose, tags }: { onClose: () => void; tags: Doc<"tags">[] }) {
  const { businessId } = useWorkspace()
  const create = useMutation(api.contacts.tags.create)
  const update = useMutation(api.contacts.tags.update)
  const remove = useMutation(api.contacts.tags.remove)
  const run = useRunAction()
  const [editing, setEditing] = useState<Doc<"tags">>()
  const [deleting, setDeleting] = useState<Doc<"tags">>()
  const [saving, setSaving] = useState(false)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const fields = { businessId, name: String(data.get("name")), color: String(data.get("color")) }
    setSaving(true)
    try {
      const result = await run(() =>
        editing ? update({ ...fields, tagId: editing._id }) : create(fields),
      )
      if (result === undefined) return
      toast.success(editing ? "Tag updated" : "Tag created")
      setEditing(undefined)
      form.reset()
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Dialog
        open={!deleting}
        onOpenChange={(open) => {
          if (!open && !saving && !deleting) onClose()
        }}
      >
        <DialogContent showCloseButton={!saving} className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogTitle>Manage tags</DialogTitle>
          <DialogDescription>Create, rename, or remove tags for this workspace.</DialogDescription>
          <form key={editing?._id ?? "create"} className="grid gap-3 rounded-xl border border-edge bg-muted/30 p-3" onSubmit={save}>
            <div className="grid grid-cols-[1fr_auto] gap-3">
              <label className="grid gap-1.5 text-sm">
                Tag name
                <Input required name="name" maxLength={64} defaultValue={editing?.name} />
              </label>
              <label className="grid gap-1.5 text-sm">
                Color
                <Input
                  name="color"
                  type="color"
                  className="w-14 cursor-pointer p-1"
                  defaultValue={editing?.color ?? "#3b82f6"}
                />
              </label>
            </div>
            <div className="flex gap-2">
              <Button size="md" type="submit" loading={saving} loadingText={editing ? "Saving…" : "Creating…"}>
                {editing ? "Save tag" : "Create tag"}
              </Button>
              {editing && (
                <Button size="md"
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setEditing(undefined)}
                >
                  Cancel edit
                </Button>
              )}
            </div>
          </form>
          {!tags.length && <p className="text-sm text-muted-foreground">No tags yet.</p>}
          <ul className="grid divide-y">
            {tags.map((tag) => (
              <li key={tag._id} className="flex flex-wrap items-center gap-2 py-2">
                <span
                  className="size-2.5 rounded-full ring-1 ring-foreground/20"
                  style={{ background: tag.color }}
                  aria-hidden
                />
                <TagChip label={tag.name} />
                <span className="mr-auto text-muted-foreground">
                  {tag.contactCount.toLocaleString()} contacts
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Edit ${tag.name}`}
                  onClick={() => setEditing(tag)}
                >
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Delete ${tag.name}`}
                  onClick={() => setDeleting(tag)}
                >
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
      {deleting && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setDeleting(undefined)
          }}
          title={`Delete ${deleting.name}?`}
          consequence="Removes this tag and its assignments to contacts."
          count={deleting.contactCount}
          confirmLabel="Delete tag" pendingLabel="Deleting…"
          destructive
          onConfirm={async () => {
            await remove({ businessId, tagId: deleting._id })
            if (editing?._id === deleting._id) setEditing(undefined)
            toast.success("Tag removal started")
          }}
        />
      )}
    </>
  )
}
