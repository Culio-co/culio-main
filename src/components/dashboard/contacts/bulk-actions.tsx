"use client"

import { Fragment, useState, type FormEvent } from "react"
import {
  RiChatOffLine,
  RiCheckboxMultipleLine,
  RiDeleteBinLine,
  RiDownload2Line,
  RiEraserLine,
  RiGroupLine,
  RiMegaphoneLine,
  RiMoreFill,
  RiPriceTag3Line,
} from "react-icons/ri"
import type { IconType } from "react-icons"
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { ContactOptions } from "./filters"

/** Text actions inside the table's floating selection bar. */
const pillButton = "h-9 gap-2 rounded-full px-3.5 text-sm text-muted-foreground hover:text-foreground [&_svg]:size-4.5"
const menuItem = "gap-2.5 rounded-lg px-2.5 py-2 text-sm [&_svg:not([class*='size-'])]:size-[1.125rem]"

/** In bar order: the first two allowed actions show as buttons, the rest go in the "More" menu. */
const choices = {
  addTag: { label: "Add tag", pending: "Adding…", icon: RiPriceTag3Line, consequence: "Applies the chosen tag to these contacts." },
  campaign: {
    label: "Create campaign", pending: "Creating…",
    icon: RiMegaphoneLine,
    consequence: "Creates a campaign draft with these contacts as its audience.",
  },
  addToSegment: {
    label: "Add to segment", pending: "Adding…",
    icon: RiGroupLine,
    consequence: "Adds these contacts to the chosen static segment.",
  },
  removeTag: { label: "Remove tag", pending: "Removing…", icon: RiEraserLine, consequence: "Removes the chosen tag from these contacts." },
  export: {
    label: "Export CSV", pending: "Exporting…",
    icon: RiDownload2Line,
    consequence: "Creates a CSV download that expires five minutes after it is ready.",
  },
  optOut: {
    label: "Mark opted out", pending: "Opting out…",
    icon: RiChatOffLine,
    consequence: "Stops messages across WhatsApp and SMS for these contacts.",
  },
  delete: {
    label: "Delete contacts", pending: "Deleting…",
    icon: RiDeleteBinLine,
    consequence:
      "Removes these contacts from the workspace and future campaign audiences. Their opt-outs are kept.",
  },
} satisfies Record<string, { label: string; pending: string; icon: IconType; consequence: string }>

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
  const allowed = new Set<Choice>()
  if (can("contacts.edit")) for (const item of ["addTag", "removeTag", "optOut"] as const) allowed.add(item)
  if (can("campaigns.manage")) for (const item of ["addToSegment", "campaign"] as const) allowed.add(item)
  if (can("contacts.export")) allowed.add("export")
  if (can("contacts.delete")) allowed.add("delete")
  const available = (Object.keys(choices) as Choice[]).filter((item) => allowed.has(item))
  const shown = available.filter((item) => item !== "delete").slice(0, 2) as Choice[]
  const more = available.filter((item) => !shown.includes(item))
  const pick = (next: Choice) => {
    setChoice(next)
    setTarget("")
    setError("")
  }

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
      {matches !== undefined && (
        <span role="status" className="px-2 whitespace-nowrap text-muted-foreground">
          All {matches.toLocaleString()} matching
        </span>
      )}
      {shown.map((item) => {
        const { label, icon: ActionIcon } = choices[item]
        return (
          <Button size="md" key={item} type="button" variant="ghost" className={pillButton} disabled={counting} onClick={() => pick(item)}>
            <ActionIcon aria-hidden /> {label}
          </Button>
        )
      })}
      {(more.length > 0 || canSelectMore || matches !== undefined) && (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button type="button" size="icon" variant="ghost" loading={counting} aria-label="More bulk actions"
                  className="size-9 rounded-full text-muted-foreground hover:text-foreground" />
              }
            >
              <RiMoreFill aria-hidden className="size-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" sideOffset={10} className="w-auto min-w-56 rounded-xl p-1 whitespace-nowrap">
              {matches === undefined && canSelectMore && (
                <DropdownMenuItem className={menuItem} onClick={selectMatching}>
                  <RiCheckboxMultipleLine aria-hidden /> Select all matching contacts
                </DropdownMenuItem>
              )}
              {matches !== undefined && (
                <DropdownMenuItem className={menuItem} onClick={() => setMatches(undefined)}>
                  <RiCheckboxMultipleLine aria-hidden /> Use loaded selection
                </DropdownMenuItem>
              )}
              {(canSelectMore || matches !== undefined) && more.length > 0 && <DropdownMenuSeparator className="my-1" />}
              {more.map((item) => {
                const { label, icon: ActionIcon } = choices[item]
                return (
                  <Fragment key={item}>
                    {item === "delete" && more.length > 1 && <DropdownMenuSeparator className="my-1" />}
                    <DropdownMenuItem className={menuItem} variant={item === "delete" ? "destructive" : "default"}
                      onClick={() => pick(item)}>
                      <ActionIcon aria-hidden /> {label}
                    </DropdownMenuItem>
                  </Fragment>
                )
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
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
                <Button size="md"
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setChoice(undefined)}
                >
                  Cancel
                </Button>
                <Button size="md"
                  type="submit"
                  variant={choice === "delete" ? "destructive" : "default"}
                  loading={saving} loadingText={choices[choice].pending}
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
