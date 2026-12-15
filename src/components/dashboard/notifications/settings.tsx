"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { LineSkeleton, loadingFormClassName } from "@/components/dashboard/kit/states"
import { cn } from "@/lib/utils"

import { useState } from "react"
import { useMutation } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import { notificationKinds, notificationLabels, type NotificationChannel } from "../../../../convex/lib/notificationPreferences"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { IconBrandWhatsapp } from "@tabler/icons-react"
import { PageBody, PageHeader, Panel, Pill } from "../kit/presentation"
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
    <PageBody>
      <PageHeader
        title="Notification preferences"
        description={`Choose how you get notified for activity in ${business.name}. Email alerts are grouped in rolling five-minute batches.`}
      />

      {/* Until the choices arrive, both cards show with the real activity rows and bars in place of the checkboxes. */}
      <div className="grid w-full max-w-4xl gap-5" aria-busy={!data || undefined}>
        {!data && <span role="status" className="sr-only">Loading preferences…</span>}
        <Panel title="WhatsApp alerts" actions={data?.whatsapp && <Pill tone="green">Verified</Pill>}>
          {!data ? <LineSkeleton className="text-sm" bar="w-80" /> : !data.whatsappAvailable && <p className="text-sm text-muted-foreground">Your workspace needs a connected WhatsApp Business channel.</p>}
          {!data ? null : data.whatsapp ? (
            <>
              <p className="flex items-center gap-2.5 text-sm">
                <span aria-hidden className="grid size-8 place-items-center rounded-lg bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400"><IconBrandWhatsapp className="size-4.5" /></span>
                <span>Verified number <span className="font-medium tabular-nums">{data.whatsapp.phone}</span></span>
              </p>
              <p className="text-sm text-muted-foreground">WhatsApp alerts can be sent for 24 hours after you message your workspace’s WhatsApp Business number.</p>
              <p className="text-sm text-muted-foreground">Current delivery window ends {new Intl.DateTimeFormat(undefined, {
                dateStyle: "medium", timeStyle: "short", timeZone: business.timezone,
              }).format(data.whatsapp.windowEndsAt)}.</p>
              <div className="flex flex-wrap items-center gap-3">
                <a className="text-sm font-medium text-primary underline-offset-4 hover:underline" href={data.whatsapp.renewalUrl} target="_blank" rel="noreferrer">Renew delivery window in WhatsApp</a>
                <Button variant="outline" size="sm" onClick={() => run(async () => {
                  await unlink({ businessId })
                  setPending(undefined)
                })}>Remove number</Button>
              </div>
            </>
          ) : data.whatsappAvailable && (
            <form className="grid gap-1.5" onSubmit={async event => {
              event.preventDefault()
              setWorking(true)
              try {
                setPending(await run(() => verify({ businessId, phone })))
              } finally {
                setWorking(false)
              }
            }}>
              <label className="text-sm font-medium" htmlFor="alert-whatsapp-number">Your WhatsApp number</label>
              <div className="flex flex-wrap gap-2 sm:max-w-md">
                <Input id="alert-whatsapp-number" className="w-auto grow" type="tel" autoComplete="tel"
                  value={phone} onChange={event => { setPhone(event.target.value); setPending(undefined) }} required />
                <Button size="md" type="submit" loading={working} loadingText="Preparing…">Verify number</Button>
              </div>
              {pending && (
                <p className="text-sm">
                  <a className="font-medium text-primary underline underline-offset-4" href={pending.url} target="_blank" rel="noreferrer">Open WhatsApp to verify</a>{" "}
                  and send the prefilled message within 10 minutes.
                </p>
              )}
            </form>
          )}
        </Panel>

        <Panel title="Alerts by channel" description="Pick where each kind of activity reaches you." bodyClassName="overflow-hidden p-3 sm:p-3 md:p-0">
        <div className={cn("min-w-0 overflow-x-auto", !data && loadingFormClassName)} inert={!data}>
          <table role="table" data-responsive-table className="w-full text-sm">
            <thead role="rowgroup" className="text-xs text-muted-foreground md:bg-muted/45">
              <tr role="row">
                <th role="columnheader" scope="col" className="h-10 px-4 text-left font-medium">Activity</th>
                {channels.map(([channel, label]) => <th key={channel} role="columnheader" scope="col" className="h-10 w-28 px-3 text-center font-medium last:pr-4">{label}</th>)}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {(data?.choices ?? notificationKinds.map(kind => ({ kind, inApp: false, email: false, whatsapp: false }))).map(choice => (
                <tr key={choice.kind} role="row" className="bg-card md:hover:bg-muted/35">
                  <th role="rowheader" data-card-title scope="row" className="px-4 py-2.5 text-left font-medium md:border-t md:border-edge">{notificationLabels[choice.kind]}</th>
                  {channels.map(([channel, label]) => (
                    <td key={channel} role="cell" data-label={label} className="px-3 py-2.5 text-center last:pr-4 md:border-t md:border-edge">
                      <label className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center md:min-h-0 md:min-w-0">
                        <Checkbox
                          aria-label={`${notificationLabels[choice.kind]}, ${label}`}
                          checked={choice[channel]}
                          disabled={channel === "whatsapp" && !data?.whatsapp}
                          onCheckedChange={enabled => {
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
        </Panel>
        <p className="px-1 text-sm text-muted-foreground">Browser push · Later</p>
      </div>
    </PageBody>
  )
}
