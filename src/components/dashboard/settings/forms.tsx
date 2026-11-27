"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { useState, type ComponentProps, type FormEvent, type ReactNode } from "react"
import { toast } from "sonner"
import { useRunAction } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export const panel = "grid gap-4 rounded-xl border bg-card p-4 md:p-5"
export const selectClass = "h-9 max-w-full rounded-md border bg-background px-2 text-sm"
export const field = (data: FormData, key: string) => String(data.get(key) ?? "")

export function TextField({ label, ...props }: ComponentProps<"input"> & { label: string }) {
  return <label className="grid gap-1.5 text-sm font-medium">{label}<Input {...props} /></label>
}

export function Toggle({ label, name, checked }: { label: string; name: string; checked: boolean }) {
  return <label className="flex items-center gap-2 text-sm"><Checkbox name={name} defaultChecked={checked} />{label}</label>
}

export function SaveForm({ children, save, label = "Save changes", success = "Settings saved." }: {
  children: ReactNode; save: (data: FormData) => Promise<unknown>; label?: string; success?: string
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
  return <form className={panel} method="post" onSubmit={submit}>
    <fieldset disabled={busy} className="contents">{children}</fieldset>
    <div><Button type="submit" loading={busy}>{label}</Button></div>
  </form>
}
