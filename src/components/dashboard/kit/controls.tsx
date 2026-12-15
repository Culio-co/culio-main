"use client"

import { SearchIcon } from "@/components/ui/search-icon"
import { useState, type ReactNode } from "react"
import type * as React from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { api } from "../../../../convex/_generated/api"
import { useWorkspacePaginatedQuery, useWorkspaceQuery } from "./workspace"
import { Input } from "@/components/ui/input"
import { DatePicker } from "@/components/ui/date-picker"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

/** A native select dressed like the dashboard's pill controls. */
export const selectClassName = cn(
  "h-8 max-w-full min-w-0 cursor-pointer appearance-none rounded-lg border border-edge bg-card bg-[length:1rem] bg-[right_0.5rem_center] bg-no-repeat py-1 pr-8 pl-2.5 text-sm",
  "bg-[url(data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20viewBox%3D%270%200%2024%2024%27%20fill%3D%27none%27%20stroke%3D%27%238a8a8a%27%20stroke-width%3D%272%27%20stroke-linecap%3D%27round%27%20stroke-linejoin%3D%27round%27%3E%3Cpath%20d%3D%27M8%209l4-4%204%204M16%2015l-4%204-4-4%27%2F%3E%3C%2Fsvg%3E)]",
  "hover:bg-muted/40 focus-visible:border-primary",
  "disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive dark:bg-input/30",
)

/** A search box with a leading magnifier, sized for page toolbars. */
export function SearchField({ className, inputClassName, label, pill, ...props }: React.ComponentProps<"input"> & { label: string; pill?: boolean; inputClassName?: string }) {
  return (
    <div className={cn("relative min-w-0 flex-1 basis-56 sm:max-w-xs", className)}>
      <SearchIcon aria-hidden className={cn("pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground", pill && "left-3")} />
      <Input aria-label={label} type="search" {...props} className={cn("h-8 rounded-lg border-edge bg-card pl-8", pill && "h-10 rounded-full pr-3 pl-9 focus-visible:ring-2 focus-visible:ring-primary/50", inputClassName)} />
    </div>
  )
}

/** A labelled field: small label above, control below. */
export function Field({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("grid min-w-0 content-start gap-1.5 text-sm", className)}>
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  )
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  consequence,
  count,
  confirmLabel,
  pendingLabel,
  confirmation,
  destructive,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  consequence: string
  count?: number
  confirmLabel: string
  /** Shown beside a spinner while onConfirm runs, e.g. "Deleting…". */
  pendingLabel: string
  confirmation?: string
  destructive?: boolean
  onConfirm: () => Promise<void> | void
}) {
  const [typed, setTyped] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  async function confirm() {
    setPending(true)
    setError("")
    try {
      await onConfirm()
      onOpenChange(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Please try again.")
    } finally {
      setPending(false)
      setTyped("")
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) {
          setTyped("")
          setError("")
          onOpenChange(next)
        }
      }}
    >
      <DialogContent
        className="max-md:h-dvh max-md:max-w-full max-md:content-start"
        footer={
          <DialogFooter>
            <Button size="md" variant="outline" disabled={pending} onClick={() => { setTyped(""); setError(""); onOpenChange(false) }}>
              Cancel
            </Button>
            <Button size="md"
              variant={destructive ? "destructive" : "default"}
              loading={pending} loadingText={pendingLabel}
              disabled={!!confirmation && typed !== confirmation}
              onClick={confirm}
            >
              {confirmLabel}
            </Button>
          </DialogFooter>
        }
      >
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {consequence} {count !== undefined && `Affected items: ${count}.`}
        </DialogDescription>
        {confirmation && (
          <label className="grid gap-1.5 text-sm">
            <span>Type <strong className="font-medium">{confirmation}</strong> to confirm</span>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </DialogContent>
    </Dialog>
  )
}

export function StepWizard({
  steps,
  onSave,
  onFinish,
  startIndex = 0,
  stepOffset = 0,
  totalSteps,
  finishLabel = "Finish",
  finishPendingLabel = "Finishing…",
}: {
  steps: { title: string; content: ReactNode; validate?: () => boolean | Promise<boolean> }[]
  onSave?: (step: number) => void | Promise<void>
  onFinish: () => void | Promise<void>
  startIndex?: number
  stepOffset?: number
  totalSteps?: number
  finishLabel?: string
  /** Shown beside a spinner while the last step finishes. */
  finishPendingLabel?: string
}) {
  const [index, setIndex] = useState(startIndex)
  const [busy, setBusy] = useState<"back" | "next">()
  const [error, setError] = useState("")
  const step = steps[index]
  if (!step) return null
  async function move(forward: boolean) {
    setBusy(forward ? "next" : "back")
    setError("")
    try {
      if (forward && step.validate && !(await step.validate())) {
        setError("Check the fields before continuing.")
        return
      }
      await onSave?.(index)
      if (forward && index === steps.length - 1) await onFinish()
      else setIndex(index + (forward ? 1 : -1))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save this step.")
    } finally {
      setBusy(undefined)
    }
  }
  return (
    <section className="grid gap-5">
      <div className="grid gap-2">
        <div aria-hidden className="flex max-w-xs gap-1.5">
          {Array.from({ length: totalSteps ?? steps.length + stepOffset }, (_, step) => (
            <span key={step} className={cn("h-1 flex-1 rounded-full bg-muted", step <= index + stepOffset && "bg-primary")} />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Step {index + stepOffset + 1} of {totalSteps ?? steps.length + stepOffset}
        </p>
        <h2 className="text-lg leading-tight font-medium tracking-tight">{step.title}</h2>
      </div>
      {step.content}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-between gap-2 border-t pt-4">
        <Button size="md" variant="outline" disabled={!index || !!busy} loading={busy === "back"} loadingText="Saving…" onClick={() => move(false)}>
          Back
        </Button>
        <Button size="md" disabled={!!busy} loading={busy === "next"}
          loadingText={index === steps.length - 1 ? finishPendingLabel : onSave ? "Saving…" : "Next"} onClick={() => move(true)}>
          {index === steps.length - 1 ? finishLabel : "Next"}
        </Button>
      </div>
    </section>
  )
}

type Option = { value: string; label: string }
type PickerProps = { value: string; onChange: (value: string) => void; options: Option[]; label?: string; emptyLabel?: string; disabled?: boolean }
function Picker({ label, value, onChange, options, emptyLabel = "Select…", disabled }: PickerProps) {
  return (
    <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
      {label}
      <select
        className={selectClassName}
        aria-label={label}
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{emptyLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}
export function MemberPicker(props: PickerProps) {
  return <Picker label="Member" {...props} />
}
type WorkspacePickerProps = Omit<PickerProps, "options"> & { options?: Option[] }

function WorkspaceTagPicker(props: Omit<PickerProps, "options">) {
  const options = useWorkspaceQuery(api.contacts.queries.filterOptions, {})
  return <Picker label="Tag" {...props} options={options?.tags.map(tag => ({ value: tag._id, label: tag.name })) ?? []} />
}
export function TagPicker({ options, ...props }: WorkspacePickerProps) {
  return options ? <Picker label="Tag" {...props} options={options} /> : <WorkspaceTagPicker {...props} />
}

function WorkspaceContactPicker(props: Omit<PickerProps, "options">) {
  const [search, setSearch] = useState("")
  const contacts = useWorkspacePaginatedQuery(api.contacts.queries.listForPicker, { search: search.trim() || undefined }, 25)
  const [chosen, setChosen] = useState<Option>()
  const options = chosen?.value === props.value && !contacts.results.some(option => option.value === chosen.value)
    ? [chosen, ...contacts.results] : contacts.results
  return (
    <div className="grid gap-2">
      <Input aria-label="Search contacts to pick" placeholder="Search name or phone" value={search} onChange={event => setSearch(event.target.value)} />
      <Picker label="Contact" {...props} options={options} onChange={value => {
        setChosen(options.find(option => option.value === value))
        props.onChange(value)
      }} />
      {contacts.status === "CanLoadMore" && <Button size="md" type="button" variant="outline" onClick={() => contacts.loadMore(25)}>More contacts</Button>}
    </div>
  )
}
export function ContactPicker({ options, ...props }: WorkspacePickerProps) {
  return options ? <Picker label="Contact" {...props} options={options} /> : <WorkspaceContactPicker {...props} />
}
export function BranchPicker(props: PickerProps) {
  return <Picker label="Branch" {...props} />
}

function useFilterParams() {
  const path = usePathname()
  const search = useSearchParams()
  function update(values: Record<string, string>) {
    const params = new URLSearchParams(window.location.search)
    for (const [key, value] of Object.entries(values)) {
      if (value) params.set(key, value)
      else params.delete(key)
    }
    window.history.replaceState(null, "", path + (params.size ? "?" + params : "") + window.location.hash)
  }
  return { search, update }
}
export function FilterBar({ children }: { children: ReactNode }) {
  return (
    <div role="group" aria-label="Filters" className="flex flex-wrap items-center gap-2">
      {children}
    </div>
  )
}
export function FilterChips({ names }: { names: string[] }) {
  const { search, update } = useFilterParams()
  return (
    <div className="flex flex-wrap gap-2">
      {names
        .filter((key) => search.has(key))
        .map((key) => (
          <Button key={key} size="sm" variant="outline" className="rounded-full" onClick={() => update({ [key]: "" })}>
            <span className="capitalize">{key}</span> · {search.get(key)} <span aria-hidden>×</span>
            <span className="sr-only">Clear</span>
          </Button>
        ))}
    </div>
  )
}
export function ChannelFilter() {
  const { search, update } = useFilterParams()
  return (
    <label className="inline-flex">
      <span className="sr-only">Channel</span>
      <select className={selectClassName} value={search.get("channel") ?? ""} onChange={(e) => update({ channel: e.target.value })}>
        <option value="">All channels</option>
        <option value="whatsapp">WhatsApp</option>
        <option value="sms">SMS</option>
      </select>
    </label>
  )
}
export function DateRangePicker() {
  const { search, update } = useFilterParams()
  const range = search.get("range") ?? "7d"
  return (
    <div className="flex flex-wrap gap-2">
      <label className="inline-flex">
        <span className="sr-only">Date range</span>
        <select className={selectClassName} value={range} onChange={(e) => update({ range: e.target.value, from: "", to: "" })}>
          {Object.entries({
            today: "Today",
            "7d": "Last 7 days",
            "30d": "Last 30 days",
            "90d": "Last 90 days",
            custom: "Custom",
          }).map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {range === "custom" && (
        <DatePicker
          mode="range"
          aria-label="Custom dates"
          className={cn(selectClassName, "w-auto bg-none pr-2.5")}
          value={search.get("from") ? { from: search.get("from")!, to: search.get("to") || undefined } : null}
          onValueChange={(next) => update({ from: next?.from ?? "", to: next?.to ?? "" })}
        />
      )}
    </div>
  )
}
