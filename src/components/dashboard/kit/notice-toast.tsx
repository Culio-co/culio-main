"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { toast } from "sonner"

export type Notice = {
  /** Changes when the notice should be shown again, e.g. "contacts:90" after "contacts:70". */
  version: string
  severity: "info" | "warning" | "critical"
  message: string
  action?: { label: string; href: string }
}

const storagePrefix = "culio:notice:"
const memory = new Map<string, string>()

function readShown(slot: string) {
  try {
    return window.sessionStorage.getItem(storagePrefix + slot)
  } catch {
    return memory.get(slot) ?? null
  }
}

function writeShown(slot: string, version: string | null) {
  try {
    if (version === null) window.sessionStorage.removeItem(storagePrefix + slot)
    else window.sessionStorage.setItem(storagePrefix + slot, version)
  } catch {
    if (version === null) memory.delete(slot)
    else memory.set(slot, version)
  }
}

/**
 * Shows a notice as a toast once per browser session. `notice: null` means the condition has
 * cleared, so it will toast again if it comes back; `undefined` means it is not known yet.
 * Render it after the `<Toaster />`, which only receives toasts once it has mounted.
 */
export function NoticeToast({ slot, notice }: { slot: string; notice: Notice | null | undefined }) {
  const router = useRouter()
  const known = notice !== undefined
  const version = notice?.version
  const severity = notice?.severity
  const message = notice?.message
  const actionLabel = notice?.action?.label
  const actionHref = notice?.action?.href

  useEffect(() => {
    if (!known) return

    if (version === undefined || severity === undefined || message === undefined) {
      writeShown(slot, null)
      toast.dismiss(slot)
      return
    }
    if (readShown(slot) === version) return
    writeShown(slot, version)

    const show =
      severity === "critical" ? toast.error : severity === "warning" ? toast.warning : toast.info
    show(message, {
      id: slot,
      closeButton: true,
      duration: severity === "critical" ? Infinity : 10_000,
      // Keeps the toast's countdown line in step (see src/components/ui/sonner.tsx).
      className: severity === "critical" ? "[--toast-duration:0s]" : "[--toast-duration:10s]",
      action:
        actionLabel && actionHref
          ? { label: actionLabel, onClick: () => router.push(actionHref) }
          : undefined,
    })
    // Depend on the fields: callers build a fresh `notice` object on every render.
  }, [slot, known, version, severity, message, actionLabel, actionHref, router])

  return null
}
