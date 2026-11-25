"use client"

import Link from "next/link"
import { useState } from "react"
import { useMutation } from "convex/react"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import { Button } from "@/components/ui/button"
import { ConfirmDialog, PageBody, PageHeader, RelativeTime, useRunAction, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"

export function LoadSampleData({ label = "Explore with sample data" }: { label?: string }) {
  const { business, businessId, can } = useWorkspace()
  const load = useMutation(api.workspace.demo.load)
  const run = useRunAction()
  const [pending, setPending] = useState(false)
  if (!can("settings.manage") || business.sampleDataLoaded) return null

  return (
    <Button variant="outline" disabled={pending} onClick={async () => {
      setPending(true)
      try {
        const result = await run(() => load({ businessId }))
        if (result?.changed) toast.success("Sample data loaded")
      } finally {
        setPending(false)
      }
    }}>
      {pending ? "Loading sample data…" : label}
    </Button>
  )
}

export function SampleWorkspace() {
  const { business, can } = useWorkspace()
  const demo = useWorkspaceQuery(api.workspace.demo.overview, business.sampleDataLoaded ? {} : "skip")
  if (!demo) return null

  return (
    <section className="space-y-4 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Sample workspace activity</h2>
        {can("settings.manage") && <Link href="/dashboard/settings/data" className="text-sm underline">Manage sample data</Link>}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <Link className="underline underline-offset-4" href="/dashboard/contacts">{demo.contacts} sample contacts</Link>
        {can("inbox.manage") && <Link className="underline underline-offset-4" href="/dashboard/inbox">{demo.conversations} sample conversations</Link>}
        {demo.campaigns > 0 && can("campaigns.manage") && <Link className="underline underline-offset-4" href="/dashboard/campaigns">{demo.campaigns} sample campaigns</Link>}
      </div>
      <ul className="divide-y text-sm">
        {demo.activity.map((event) => (
          <li key={event.at} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>{event.summary}</span>
            <span className="text-xs text-muted-foreground"><RelativeTime at={event.at} /></span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function SampleDataSettings() {
  const { business, businessId, can } = useWorkspace()
  const clear = useMutation(api.workspace.demo.clear)
  const [confirm, setConfirm] = useState(false)

  return (
    <PageBody>
      <PageHeader title="Data import and export" />
      <section className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold">Sample data</h2>
        {business.sampleDataLoaded ? (
          <>
            <p className="text-sm text-muted-foreground">Sample data is active in this workspace.</p>
            {can("settings.manage") && <Button variant="destructive" onClick={() => setConfirm(true)}>Delete sample data</Button>}
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">Explore Culio with sample contacts, conversations, and campaigns.</p>
            <LoadSampleData />
          </>
        )}
      </section>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete sample data?"
        consequence="This will remove the demo contacts, conversations, campaigns, and activity from your workspace. Your workspace records and any starter templates or tags you’ve started using will be kept."
        confirmLabel="Delete sample data"
        destructive
        onConfirm={async () => {
          const result = await clear({ businessId })
          if (result.changed) toast.success("Sample data deleted")
        }}
      />
    </PageBody>
  )
}