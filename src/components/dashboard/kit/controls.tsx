"use client"

import { useState, type ReactNode } from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { api } from "../../../../convex/_generated/api"
import { useWorkspacePaginatedQuery, useWorkspaceQuery } from "./workspace"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  consequence,
  count,
  confirmLabel,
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
            <Button variant="outline" disabled={pending} onClick={() => { setTyped(""); setError(""); onOpenChange(false) }}>
              Cancel
            </Button>
            <Button
              variant={destructive ? "destructive" : "default"}
              loading={pending}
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
          <label>
            Type {confirmation} to confirm
            <input className="block w-full border p-2" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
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
}: {
  steps: { title: string; content: ReactNode; validate?: () => boolean | Promise<boolean> }[]
  onSave?: (step: number) => void | Promise<void>
  onFinish: () => void | Promise<void>
  startIndex?: number
  stepOffset?: number
  totalSteps?: number
  finishLabel?: string
}) {
  const [index, setIndex] = useState(startIndex)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const step = steps[index]
  if (!step) return null
  async function move(forward: boolean) {
    setBusy(true)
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
      setBusy(false)
    }
  }
  return (
    <section className="grid gap-4">
      <p>
        Step {index + stepOffset + 1} of {totalSteps ?? steps.length + stepOffset}
      </p>
      <h2>{step.title}</h2>
      {step.content}
      {error && <p role="alert">{error}</p>}
      <div className="flex gap-2">
        <Button variant="outline" disabled={!index || busy} onClick={() => move(false)}>
          Back
        </Button>
        <Button disabled={busy} onClick={() => move(true)}>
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
    <label className="inline-flex items-center gap-2 text-sm">
      {label}
      <select
        className="rounded border bg-background p-2"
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
      {contacts.status === "CanLoadMore" && <Button type="button" variant="outline" onClick={() => contacts.loadMore(25)}>More contacts</Button>}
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
    <div role="group" aria-label="Filters" className="flex flex-wrap items-center gap-3">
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
          <Button key={key} variant="outline" onClick={() => update({ [key]: "" })}>
            Clear {key} · {search.get(key)}
          </Button>
        ))}
    </div>
  )
}
export function ChannelFilter() {
  const { search, update } = useFilterParams()
  return (
    <label>
      Channel{" "}
      <select value={search.get("channel") ?? ""} onChange={(e) => update({ channel: e.target.value })}>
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
      <label>
        Date range{" "}
        <select value={range} onChange={(e) => update({ range: e.target.value, from: "", to: "" })}>
          {Object.entries({
            today: "Today",
            "7d": "7 days",
            "30d": "30 days",
            "90d": "90 days",
            custom: "Custom",
          }).map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {range === "custom" && (
        <>
          <label>
            From{" "}
            <input
              type="date"
              max={search.get("to") || undefined}
              value={search.get("from") ?? ""}
              onChange={(e) => update({ from: e.target.value })}
            />
          </label>
          <label>
            To{" "}
            <input
              type="date"
              min={search.get("from") || undefined}
              value={search.get("to") ?? ""}
              onChange={(e) => update({ to: e.target.value })}
            />
          </label>
        </>
      )}
    </div>
  )
}
