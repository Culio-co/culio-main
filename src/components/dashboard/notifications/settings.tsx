"use client"

import { ListSkeleton } from "@/components/dashboard/kit/states"

import { useState } from "react"
import Link from "next/link"
import { useMutation } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import { notificationLabels, type NotificationChannel } from "../../../../convex/lib/notificationPreferences"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useRunAction, useWorkspace, useWorkspaceQuery } from "../kit/workspace"

const channels = [
  ["inApp", "In-app"], ["email", "Email"], ["whatsapp", "WhatsApp"],
] as const satisfies ReadonlyArray<readonly [NotificationChannel, string]>

export function NotificationSettings() {
  const { businessId, business } = useWorkspace()
  const data = useWorkspaceQuery(api.notifications.queries.settings, {})
  const set = useMutation(api.notifications.mutations.setPreference).withOptimisticUpdate((store, args) => {
    const scope = { businessId: args.businessId }
    const current = store.getQuery(api.notifications.queries.settings, scope)
    if (current) store.setQuery(api.notifications.queries.settings, scope, {
      ...current,
      choices: current.choices.map(choice => choice.kind === args.kind
        ? { ...choice, [args.channel]: args.enabled }
        : choice),
    })
  })
  const verify = useMutation(api.notifications.mutations.startWhatsappVerification)
  const unlink = useMutation(api.notifications.mutations.unlinkWhatsapp)
  const run = useRunAction()
  const [phone, setPhone] = useState("")
  const [pending, setPending] = useState<{ url: string; expiresAt: number }>()
  const [working, setWorking] = useState(false)

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-4 md:p-6">
      <header>
        <Link className="text-sm underline underline-offset-4" href="/dashboard/notifications">Back to notifications</Link>
        <h1 className="mt-2 text-2xl font-semibold">Notification preferences</h1>
        <p className="mt-1 text-sm text-muted-foreground">Choose how you get notified for activity in {business.name}. Email alerts are grouped in rolling five-minute batches.</p>
      </header>

      {!data ? <ListSkeleton label="Loading preferences…" /> : <>
        <section className="space-y-3 rounded-md border p-4">
          <h2 className="font-semibold">WhatsApp alerts</h2>
          {!data.whatsappAvailable && <p className="text-sm text-muted-foreground">Your workspace needs a connected WhatsApp Business channel.</p>}
          {data.whatsapp ? (
            <>
              <p className="text-sm">Verified number {data.whatsapp.phone}</p>
              <p className="text-sm text-muted-foreground">WhatsApp alerts can be sent for 24 hours after you message your workspace’s WhatsApp Business number.</p>
              <p className="text-sm text-muted-foreground">Current delivery window ends {new Intl.DateTimeFormat(undefined, {
                dateStyle: "medium", timeStyle: "short", timeZone: business.timezone,
              }).format(data.whatsapp.windowEndsAt)}.</p>
              <div className="flex flex-wrap items-center gap-3">
                <a className="text-sm font-medium underline underline-offset-4" href={data.whatsapp.renewalUrl} target="_blank" rel="noreferrer">Renew delivery window in WhatsApp</a>
                <Button variant="outline" size="sm" onClick={() => run(async () => {
                  await unlink({ businessId })
                  setPending(undefined)
                })}>Remove number</Button>
              </div>
            </>
          ) : data.whatsappAvailable && (
            <form className="space-y-2" onSubmit={async event => {
              event.preventDefault()
              setWorking(true)
              try {
                setPending(await run(() => verify({ businessId, phone })))
              } finally {
                setWorking(false)
              }
            }}>
              <label className="text-sm font-medium" htmlFor="alert-whatsapp-number">Your WhatsApp number</label>
              <div className="flex flex-wrap gap-2">
                <Input id="alert-whatsapp-number" className="w-auto grow" type="tel" autoComplete="tel"
                  value={phone} onChange={event => { setPhone(event.target.value); setPending(undefined) }} required />
                <Button type="submit" disabled={working}>{working ? "Preparing…" : "Verify number"}</Button>
              </div>
              {pending && (
                <p className="text-sm">
                  <a className="font-medium underline underline-offset-4" href={pending.url} target="_blank" rel="noreferrer">Open WhatsApp to verify</a>{" "}
                  and send the prefilled message within 10 minutes.
                </p>
              )}
            </form>
          )}
        </section>

        <div className="min-w-0 overflow-x-auto md:rounded-md md:border">
          <table role="table" data-responsive-table className="w-full text-sm">
            <thead role="rowgroup" className="bg-muted/50">
              <tr role="row">
                <th role="columnheader" scope="col" className="px-3 py-2 text-left font-medium">Activity</th>
                {channels.map(([channel, label]) => <th key={channel} role="columnheader" scope="col" className="px-2 py-2 font-medium">{label}</th>)}
              </tr>
            </thead>
            <tbody role="rowgroup" className="md:divide-y">
              {data.choices.map(choice => (
                <tr key={choice.kind} role="row">
                  <th role="rowheader" data-card-title scope="row" className="px-3 py-2 text-left font-normal">{notificationLabels[choice.kind]}</th>
                  {channels.map(([channel, label]) => (
                    <td key={channel} role="cell" data-label={label} className="px-2 py-2 text-center">
                      <label className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center md:min-h-0 md:min-w-0">
                        <input
                          type="checkbox"
                          className="size-4 accent-primary"
                          aria-label={`${notificationLabels[choice.kind]}, ${label}`}
                          checked={choice[channel]}
                          disabled={channel === "whatsapp" && !data.whatsapp}
                          onChange={event => {
                            const enabled = event.target.checked
                            void run(() => set({ businessId, kind: choice.kind, channel, enabled }))
                          }}
                        />
                      </label>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-muted-foreground">Browser push · Later</p>
      </>}
    </div>
  )
}
