"use client"

import { LineSkeleton, RowsSkeleton } from "@/components/dashboard/kit/states"
import { Skeleton } from "@/components/ui/skeleton"

import { useState, type FormEvent } from "react"
import { useMutation } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import type { Doc } from "../../../../convex/_generated/dataModel"
import { useRunAction, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

type Reply = Doc<"savedReplies">

export function SavedRepliesDialog({ onClose, onInsert }: { onClose: () => void; onInsert?: (body: string) => void }) {
  const { businessId } = useWorkspace()
  const replies = useWorkspaceQuery(api.inbox.savedReplies.list, {})
  const create = useMutation(api.inbox.savedReplies.create)
  const update = useMutation(api.inbox.savedReplies.update)
  const remove = useMutation(api.inbox.savedReplies.remove)
  const run = useRunAction()
  const [search, setSearch] = useState("")
  const [editor, setEditor] = useState<Reply | "new">()
  const [deleting, setDeleting] = useState<Reply>()
  const [busy, setBusy] = useState(false)
  const query = search.trim().replace(/^\//, "").toLowerCase()
  const matches = replies?.filter(row => [row.title, row.shortcut].some(value => value?.toLowerCase().includes(query)))
  const edited = typeof editor === "object" ? editor : undefined

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const data = {
      businessId,
      title: String(form.get("title") ?? ""),
      body: String(form.get("body") ?? ""),
      shortcut: String(form.get("shortcut") ?? "") || undefined,
    }
    setBusy(true)
    try {
      const saved = edited
        ? await run(() => update({ ...data, replyId: edited._id }))
        : await run(() => create(data))
      if (saved !== undefined) {
        setEditor(undefined)
        setSearch("")
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
      <DialogContent
        className="max-h-[85dvh] overflow-y-auto sm:max-w-lg"
        showCloseButton={!busy}
        render={editor ? <form onSubmit={save} /> : undefined}
        footer={editor ? (
          <DialogFooter>
            <Button size="md" type="button" variant="outline" disabled={busy} onClick={() => setEditor(undefined)}>Cancel</Button>
            <Button size="md" type="submit" loading={busy} loadingText="Saving…">Save reply</Button>
          </DialogFooter>
        ) : deleting ? (
          <DialogFooter>
            <Button size="md" variant="outline" disabled={busy} onClick={() => setDeleting(undefined)}>Cancel</Button>
            <Button size="md" variant="destructive" loading={busy} loadingText="Deleting…" onClick={async () => {
              setBusy(true)
              try {
                if (await run(() => remove({ businessId, replyId: deleting._id })) !== undefined) setDeleting(undefined)
              } finally {
                setBusy(false)
              }
            }}>Delete reply</Button>
          </DialogFooter>
        ) : undefined}
      >
        <DialogTitle>Saved replies</DialogTitle>
        <DialogDescription>Save responses your team can reuse in the Inbox.</DialogDescription>
        {editor ? (
          <div key={edited?._id ?? "new"} className="grid gap-3">
            <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">Title</span><Input name="title" maxLength={80} defaultValue={edited?.title} required /></label>
            <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">Shortcut (optional)</span><Input name="shortcut" maxLength={33} placeholder="/hours" defaultValue={edited?.shortcut} /></label>
            <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">Reply text</span><Textarea name="body" maxLength={4096} defaultValue={edited?.body} required /></label>
          </div>
        ) : deleting ? (
          <div className="grid gap-3">
            <p className="text-sm">Delete “{deleting.title}” for the whole team?</p>
          </div>
        ) : (
          <>
            <div className="flex gap-2">
              <Input aria-label="Search saved replies" placeholder="Search title or shortcut" value={search} onChange={event => setSearch(event.target.value)} />
              <Button size="md" variant="outline" onClick={() => setEditor("new")}>New reply</Button>
            </div>
            {!matches ? (
              <ul className="divide-y divide-edge">
                <RowsSkeleton label="Loading saved replies…" as="li" rows={3} className="space-y-2 py-3">
                  {index => <>
                    <div aria-hidden className="flex flex-wrap items-center justify-between gap-2">
                      <LineSkeleton className="text-sm font-medium" bar={["w-32", "w-40", "w-28"][index]} />
                      <span className="flex gap-1">{onInsert && <Skeleton className="h-6 w-13 rounded-md" />}<Skeleton className="h-6 w-10 rounded-md" /><Skeleton className="h-6 w-13 rounded-md" /></span>
                    </div>
                    <span aria-hidden className="grid text-sm"><LineSkeleton bar="w-full" /><LineSkeleton bar={index % 2 ? "w-1/2" : "w-2/3"} /></span>
                  </>}
                </RowsSkeleton>
              </ul>
            )
              : matches.length === 0 ? <p role="status" className="py-4 text-center text-sm text-muted-foreground">{query ? "No matching replies." : "No saved replies yet."}</p>
                : <ul className="divide-y divide-edge">
                  {matches.map(row => (
                    <li className="space-y-2 py-3" key={row._id}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-medium">{row.title} {row.shortcut && <code className="ml-1 rounded bg-muted px-1 py-0.5 text-xs font-normal text-muted-foreground">/{row.shortcut}</code>}</h3>
                        <div className="flex flex-wrap gap-1">
                          {onInsert && <Button size="xs" onClick={() => onInsert(row.body)} aria-label={`Insert ${row.title}`}>Insert</Button>}
                          <Button size="xs" variant="outline" onClick={() => setEditor(row)} aria-label={`Edit ${row.title}`}>Edit</Button>
                          <Button size="xs" variant="ghost" onClick={() => setDeleting(row)} aria-label={`Delete ${row.title}`}>Delete</Button>
                        </div>
                      </div>
                      <p className="line-clamp-3 text-sm whitespace-pre-wrap break-words text-muted-foreground">{row.body}</p>
                    </li>
                  ))}
                </ul>}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}