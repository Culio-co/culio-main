"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { useState, type ComponentProps, type FormEvent, type ReactNode } from "react"
import { toast } from "sonner"
import { loadingFormClassName, selectClassName, useRunAction } from "@/components/dashboard/kit"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export const panel = "grid min-w-0 content-start gap-4 rounded-2xl border border-edge bg-card p-4 md:p-5 [&>h2]:text-base [&>h2]:font-medium [&>h2]:tracking-tight"
/** A red-tinted card for irreversible actions. */
export const dangerPanel = cn(panel, "border-destructive/25 bg-destructive/[0.03] dark:bg-destructive/5")
export const selectClass = cn(selectClassName, "h-9 font-normal")
/** A list of setting rows inside a card. */
export const rowList = "divide-y divide-edge rounded-xl border border-edge"
export const field = (data: FormData, key: string) => String(data.get(key) ?? "")

export function TextField({ label, ...props }: ComponentProps<"input"> & { label: ReactNode }) {
  // Base UI's input is uncontrolled with `defaultValue` and warns if it changes after mount.
  // Remount when the live (Convex) value changes so the field shows the new value cleanly.
  return <label className="grid min-w-0 content-start gap-1.5 text-sm font-medium">{label}<Input key={String(props.defaultValue ?? "")} {...props} className="font-normal" /></label>
}

/** A checkbox setting laid out as a list row. Group several inside `rowList`. */
export function Toggle({ label, name, checked, description }: { label: string; name: string; checked: boolean; description?: ReactNode }) {
  return <div className="grid gap-0.5 px-3.5 py-3 text-sm">
    <label className="flex cursor-pointer items-center justify-between gap-4 font-medium">
      {label}
      <Checkbox name={name} defaultChecked={checked} />
    </label>
    {description && <p className="pr-10 text-xs text-muted-foreground">{description}</p>}
  </div>
}

/** Heading row for a settings card: title and muted line left, actions right. */
export function PanelHeading({ title, description, actions, level = 2 }: {
  title: ReactNode; description?: ReactNode; actions?: ReactNode; level?: 2 | 3
}) {
  const Heading = level === 2 ? "h2" : "h3"
  return <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
    <div className="min-w-0">
      <Heading className="text-base leading-tight font-medium tracking-tight">{title}</Heading>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
}

/** A labelled group inside a settings card: description left, controls right on wide screens. */
export function FormSection({ title, description, children, className }: {
  title: ReactNode; description?: ReactNode; children: ReactNode; className?: string
}) {
  return <div className={cn("grid min-w-0 gap-4 border-t border-edge pt-5 first:border-t-0 first:pt-0 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] lg:gap-8", className)}>
    <div className="min-w-0">
      <h3 className="text-sm font-medium">{title}</h3>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
    </div>
    <div className="grid min-w-0 content-start gap-4">{children}</div>
  </div>
}

/** Pass `loading` to draw the form before its values arrive: the same card and fields, with bars in place of controls. */
export function SaveForm({ children, save, label = "Save changes", pendingLabel = "Saving…", success = "Settings saved.", title, description, actions, loading = false }: {
  children: ReactNode; save: (data: FormData) => Promise<unknown>; label?: string; pendingLabel?: string; success?: string
  title?: ReactNode; description?: ReactNode; actions?: ReactNode; loading?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const run = useRunAction()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    setBusy(true)
    try {
      if (await run(async () => { await save(data); return true })) toast.success(success)
    } finally { setBusy(false) }
  }
  return <form className={cn(panel, loading && loadingFormClassName)} method="post" onSubmit={submit} inert={loading} aria-busy={loading || undefined}>
    {loading && <span role="status" className="sr-only">Loading…</span>}
    {(title || actions) && <PanelHeading title={title} description={description} actions={actions} />}
    <fieldset disabled={busy} className="contents">{children}</fieldset>
    <div className="-mx-4 -mb-4 flex justify-end rounded-b-2xl border-t border-edge bg-muted/30 px-4 py-3 md:-mx-5 md:-mb-5 md:px-5"><Button size="md" type="submit" loading={busy} loadingText={pendingLabel}>{label}</Button></div>
  </form>
}
