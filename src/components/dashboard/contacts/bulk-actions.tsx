"use client"

import { selectClassName } from "@/components/dashboard/kit"
import { cn } from "@/lib/utils"
import { useState, type FormEvent } from "react"
import { useAction, useMutation } from "convex/react"
import type { FunctionArgs } from "convex/server"
import { ConvexError } from "convex/values"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import type { Filters } from "../../../../convex/contacts/lib"
import { TagPicker, useRunAction, useUpgradeGate, useWorkspace, upgradeReason } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog"
import type { ContactOptions } from "./filters"

const choices = {
  addTag: { label: "Add tag", consequence: "Applies the chosen tag to these contacts." },
  removeTag: { label: "Remove tag", consequence: "Removes the chosen tag from these contacts." },
  addToSegment: {
    label: "Add to segment",
    consequence: "Adds these contacts to the chosen static segment.",
  },
  campaign: {
    label: "Create campaign",
    consequence: "Creates a campaign draft with these contacts as its audience.",
  },
  export: {
    label: "Export CSV",
    consequence: "Creates a CSV download that expires five minutes after it is ready.",
  },
  optOut: {
    label: "Mark opted out",
    consequence: "Stops messages across WhatsApp and SMS for these contacts.",
  },
  delete: {
    label: "Delete contacts",
    consequence:
      "Removes these contacts from the workspace and future campaign audiences. Their opt-outs are kept.",
  },
} as const

type Choice = keyof typeof choices
type BulkAction = FunctionArgs<typeof api.contacts.mutations.bulk>["action"]

export function ContactBulkActions({
  ids,
  filters,
  options,
  canSelectMore,
  onDone,
  onExport,
}: {
  ids: Id<"contacts">[]
  filters: Filters
  options: ContactOptions | undefined
  canSelectMore: boolean
  onDone: () => void
  onExport: (id: Id<"contactExports">) => void
}) {
  const { businessId, can } = useWorkspace()
  const count = useAction(api.contacts.actions.countMatches)
  const mutate = useMutation(api.contacts.mutations.bulk)
  const run = useRunAction()
  const upgrade = useUpgradeGate()
  const router = useRouter()
  const [counting, setCounting] = useState(false)
  const [matches, setMatches] = useState<number>()
  const [choice, setChoice] = useState<Choice>()
  const [target, setTarget] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const affected = matches ?? ids.length
  const tags = options?.tags ?? []
  const staticSegments = options?.segments.filter((segment) => segment.type === "static") ?? []
  const available: Choice[] = []
  if (can("contacts.edit")) available.push("addTag", "removeTag", "optOut")
  if (can("campaigns.manage")) available.push("addToSegment", "campaign")
  if (can("contacts.export")) available.push("export")
  if (can("contacts.delete")) available.push("delete")

  async function selectMatching() {
    setCounting(true)
    try {
      const total = await run(() => count({ businessId, filters }))
      if (total !== undefined && total > 0) setMatches(total)
      if (total === 0) toast.info("No contacts match these filters.")
    } finally {
      setCounting(false)
    }
  }

  function selectedAction(): BulkAction | undefined {
    if (choice === "addTag" || choice === "removeTag") {
      const tag = tags.find((item) => item._id === target)
      return tag && { type: choice, tagId: tag._id }
    }
    if (choice === "addToSegment") {
      const segment = staticSegments.find((item) => item.id === target)
      return segment && { type: choice, segmentId: segment.id }
    }
    return choice ? { type: choice } : undefined
  }
  const action = selectedAction()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!action || !affected || saving) return
    setSaving(true)
    setError("")
    try {
      const result = await mutate({
        businessId,
        selection: matches === undefined ? { ids } : { filters },
        action,
      })
      if (result.exportId) onExport(result.exportId)
      else if (result.campaignId) router.push(`/dashboard/campaigns/${result.campaignId}/edit`)
      else if (result.queued)
        toast.info("Bulk action started. You’ll get a notification when it finishes.")
      else toast.success(`Updated ${result.processed.toLocaleString()} contacts`)
      onDone()
    } catch (cause) {
      const data = cause instanceof ConvexError && typeof cause.data === "object" ? cause.data : null
      const message =
        typeof data?.message === "string" ? data.message : "Unable to complete the bulk action."
      if (data?.code === "PLAN_LIMIT") {
        setChoice(undefined)
        upgrade(upgradeReason(message, data))
      } else setError(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {matches === undefined && canSelectMore && (
        <Button variant="outline" size="sm" loading={counting} onClick={selectMatching}>
          Select all matching contacts
        </Button>
      )}
      {matches !== undefined && (
        <>
          <span role="status">All {matches.toLocaleString()} matching contacts selected</span>
          <Button variant="ghost" size="sm" onClick={() => setMatches(undefined)}>
            Use loaded selection
          </Button>
        </>
      )}
      <label className="text-sm">
        <span className="sr-only">Choose bulk action</span>
        <select
          className={cn(selectClassName, "h-8")}
          value=""
          disabled={counting}
          onChange={(event) => {
            const next = available.find((item) => item === event.target.value)
            if (next) {
              setChoice(next)
              setTarget("")
              setError("")
            }
          }}
        >
          <option value="">Choose action…</option>
          {available.map((item) => (
            <option key={item} value={item}>
              {choices[item].label}
            </option>
          ))}
        </select>
      </label>
      <Button variant="ghost" size="sm" onClick={onDone}>
        Clear selection
      </Button>
      {choice && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !saving) setChoice(undefined)
          }}
        >
          <DialogContent
            showCloseButton={!saving}
            render={<form onSubmit={submit} />}
            footer={
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setChoice(undefined)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant={choice === "delete" ? "destructive" : "default"}
                  loading={saving}
                  disabled={!action}
                >
                  {choices[choice].label}
                </Button>
              </DialogFooter>
            }
          >
            <DialogTitle>{choices[choice].label}</DialogTitle>
            <DialogDescription>
              {choices[choice].consequence} Affected contacts: {affected.toLocaleString()}.
              {matches !== undefined ? " The filters are checked again when the action runs." : ""}
            </DialogDescription>
            <div className="grid gap-4">
              {(choice === "addTag" || choice === "removeTag") &&
                (tags.length ? (
                  <TagPicker
                    value={target}
                    onChange={setTarget}
                    options={tags.map((tag) => ({ value: tag._id, label: tag.name }))}
                  />
                ) : (
                  <p>Create a tag in Manage tags first.</p>
                ))}
              {choice === "addToSegment" && (
                <label className="grid gap-1.5 text-sm">
                  Static segment
                  <select
                    value={target}
                    onChange={(event) => setTarget(event.target.value)}
                    className="h-9 rounded border bg-background px-2"
                  >
                    <option value="">
                      {staticSegments.length ? "Select…" : "No static segments available"}
                    </option>
                    {staticSegments.map((segment) => (
                      <option key={segment.id} value={segment.id}>
                        {segment.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
