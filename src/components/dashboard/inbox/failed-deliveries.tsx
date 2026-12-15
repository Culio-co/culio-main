"use client"

import { useState } from "react"
import { useAction } from "convex/react"
import { IconAlertCircle } from "@tabler/icons-react"
import { api } from "../../../../convex/_generated/api"
import type { Doc, Id } from "../../../../convex/_generated/dataModel"
import { useRunAction, useWorkspace } from "@/components/dashboard/kit"
import { FAILURE_REASON_LABELS } from "@/components/dashboard/messaging/labels"
import { Button } from "@/components/ui/button"
import { useInboxTime } from "./conversation-list"

export function FailedDeliveries({ failures, contactId }: {
  failures: Pick<Doc<"messages">, "failureReason">[]
  contactId: Id<"contacts">
}) {
  const { businessId, can, business } = useWorkspace()
  const now = useInboxTime()
  const run = useRunAction()
  const exportContacts = useAction(api.contacts.actions.export)
  const [busy, setBusy] = useState(false)
  const [download, setDownload] = useState<{ url: string; expiresAt: number }>()
  const reasons = new Map<string, number>()
  for (const failure of failures) {
    const label = failure.failureReason ? FAILURE_REASON_LABELS[failure.failureReason] : "Unknown reason"
    reasons.set(label, (reasons.get(label) ?? 0) + 1)
  }
  async function prepareExport() {
    setBusy(true)
    try {
      const result = await run(() => exportContacts({ businessId, selection: { ids: [contactId] } }))
      if (result?.url) setDownload({ url: result.url, expiresAt: result.expiresAt })
    } finally {
      setBusy(false)
    }
  }
  return <details className="max-h-[8rem] shrink-0 overflow-y-auto border-b border-destructive/15 bg-destructive/5 px-3 py-2 text-sm md:px-4">
    <summary className="flex cursor-pointer list-none items-center gap-1.5 font-medium text-destructive [&::-webkit-details-marker]:hidden"><IconAlertCircle className="size-4 shrink-0" aria-hidden />{failures.length} failed {failures.length === 1 ? "message" : "messages"} in loaded history</summary>
    <ul className="mt-2 space-y-1 text-muted-foreground">
      {[...reasons].map(([reason, count]) => <li key={reason}>{reason} · {count}</li>)}
    </ul>
    {can("contacts.export") && business.deletionRequestedAt === undefined && <div className="mt-2 flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" loading={busy} loadingText="Exporting…" onClick={() => void prepareExport()}>Export affected contact</Button>
      {download && download.expiresAt > now &&
        <a href={download.url} download="affected-contact.csv" className="font-medium text-primary underline-offset-4 hover:underline">Download contact CSV</a>}
    </div>}
  </details>
}
