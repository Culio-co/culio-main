"use client"

import { RelativeTime } from "@/components/dashboard/kit"
import { CardTitleHelp } from "@/components/dashboard/kit/card-title-help"
import { LineSkeleton, RowsSkeleton } from "@/components/dashboard/kit/states"
import { Skeleton } from "@/components/ui/skeleton"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { IconActivity, IconArrowRight, IconBolt, IconCalendarCheck, IconMailbox, IconMessageCircle, IconQrcode, IconSpeakerphone, IconUserPlus } from "@tabler/icons-react"
import type { FunctionReturnType } from "convex/server"
import Link from "next/link"
import type { api } from "../../../../convex/_generated/api"

type Activity = FunctionReturnType<typeof api.home.queries.activity>["page"]
type ActivityEntry = Activity[number]

const previewSize = 6
export const activityFooterThreshold = 12
const activityLinkStyle = "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground"

const activityStyles = {
  qr: { Icon: IconQrcode, tone: "bg-sky-500/12 text-sky-700 dark:text-sky-300", label: "QR code" },
  enquiry: { Icon: IconMailbox, tone: "bg-sky-500/12 text-sky-700 dark:text-sky-300", label: "Enquiries" },
  message: { Icon: IconMessageCircle, tone: "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300", label: "Messages" },
  conversion: { Icon: IconCalendarCheck, tone: "bg-primary/12 text-orange-700 dark:text-orange-300", label: "Conversation converted" },
  contact: { Icon: IconUserPlus, tone: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300", label: "Contacts" },
  campaign: { Icon: IconSpeakerphone, tone: "bg-blue-500/12 text-blue-700 dark:text-blue-300", label: "Campaigns" },
  automation: { Icon: IconBolt, tone: "bg-violet-500/12 text-violet-700 dark:text-violet-300", label: "Automations" },
  other: { Icon: IconActivity, tone: "bg-muted text-muted-foreground", label: null },
}

function activityStyle({ type, isQr }: ActivityEntry) {
  if (isQr) return activityStyles.qr
  if (type === "enquiry.created") return activityStyles.enquiry
  if (type === "conversion.recorded") return activityStyles.conversion
  if (type?.startsWith("message.") || type?.startsWith("conversation.")) return activityStyles.message
  if (type?.startsWith("contact.") || type === "import.completed" || type === "member.invited") return activityStyles.contact
  if (type?.startsWith("campaign.")) return activityStyles.campaign
  if (type?.startsWith("automation.")) return activityStyles.automation
  return activityStyles.other
}

export function RecentActivity({ workspaceName, entries, pending, more, loadMore, clearFilters }: {
  workspaceName: string
  entries: Activity
  pending: boolean
  more: boolean
  loadMore: () => void
  clearFilters?: () => void
}) {
  const latest = entries[0]
  const next = entries[previewSize]
  const viewActivity = (
    <DialogTrigger className={activityLinkStyle}>
      View activity <IconArrowRight aria-hidden="true" className="size-4" />
    </DialogTrigger>
  )

  return (
    <Dialog>
      <section aria-label="Recent activity" className="flex min-w-0 flex-col gap-2 rounded-[1.125rem] border bg-muted/65 p-1.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-2 pt-1.5">
          <h2 className="min-w-0 text-base font-medium tracking-tight wrap-anywhere">
            <CardTitleHelp description="The latest workspace activity for the selected date range, including enquiries, replies, and conversions.">
              {workspaceName ? `Happening at ${workspaceName}` : "Recent activity"}
            </CardTitleHelp>
          </h2>
          {latest && viewActivity}
        </div>

        <div className="flex min-w-0 flex-1 flex-col rounded-xl border border-edge bg-card p-4 sm:p-5">
          {latest ? (
            <>
              <p className="mb-2 text-sm text-muted-foreground">Latest activity: <RelativeTime at={latest.at} /></p>
              <ul className="space-y-1">
                {entries.slice(0, previewSize).map(entry => <ActivityRow key={entry.id} entry={entry} preview />)}
                {next && <ActivityRow key={next.id} entry={next} preview faded />}
              </ul>
              {entries.length > activityFooterThreshold && <div className="mt-auto flex justify-center pt-2">{viewActivity}</div>}
            </>
          ) : pending ? (
            <>
              <LineSkeleton className="mb-2 text-sm" bar="w-40" />
              <ul className="space-y-1">
                <RowsSkeleton label="Loading activity…" as="li" rows={previewSize} className="flex min-w-0 items-center gap-3 py-2">
                  {index => <>
                    <Skeleton aria-hidden className="size-10 shrink-0 rounded-full" />
                    <div aria-hidden className="min-w-0 flex-1 space-y-1">
                      <LineSkeleton className="text-sm leading-snug font-medium" bar={["w-56", "w-44", "w-64", "w-48", "w-52", "w-40"][index]} />
                      <LineSkeleton className="text-xs sm:text-[0.8125rem]" bar="w-28" />
                    </div>
                  </>}
                </RowsSkeleton>
              </ul>
            </>
          ) : (
            <div className="space-y-2">
              <p role="status" className="text-sm text-muted-foreground">No activity for this selection.</p>
              {clearFilters && <Button size="sm" variant="outline" onClick={clearFilters}>Clear activity filters</Button>}
            </div>
          )}
        </div>
      </section>

      <DialogContent className="sm:max-w-lg">
        <DialogTitle>Recent activity</DialogTitle>
        {latest ? (
          <ul className="space-y-1">
            {entries.map(entry => <ActivityRow key={entry.id} entry={entry} />)}
          </ul>
        ) : <p role="status" className="text-sm text-muted-foreground">No activity for this selection.</p>}
        {more && <Button className="justify-self-center" size="sm" variant="outline" loading={pending} loadingText="Loading…" onClick={loadMore}>Load more activity</Button>}
      </DialogContent>
    </Dialog>
  )
}

function ActivityRow({ entry, preview = false, faded = false }: { entry: ActivityEntry; preview?: boolean; faded?: boolean }) {
  const { Icon, tone, label } = activityStyle(entry)
  const channel = entry.channel === "whatsapp" ? "WhatsApp" : entry.channel === "sms" ? "SMS" : null
  const detail = entry.isQr || entry.type === "conversion.recorded" ? label : channel ?? label
  const summaryClass = cn("text-sm leading-snug font-medium wrap-anywhere", preview ? "line-clamp-2" : "block")

  return (
    <li aria-hidden={faded || undefined} className={cn(
      "flex min-w-0 items-center gap-3 py-2",
      faded && "pointer-events-none opacity-55 [mask-image:linear-gradient(to_bottom,#000,transparent_90%)]",
    )}>
      <span aria-hidden="true" className={cn("grid size-10 shrink-0 place-items-center rounded-full", tone)}>
        <Icon aria-hidden="true" className="size-4.5" stroke={1.75} />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        {entry.href && !faded ? (
          <Link href={entry.href} className={cn("rounded-sm underline-offset-4 outline-none hover:underline", summaryClass)}>
            {entry.summary}
          </Link>
        ) : <p className={summaryClass}>{entry.summary}</p>}
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground sm:text-[0.8125rem]">
          {detail && <><span>{detail}</span><span aria-hidden="true">·</span></>}
          <RelativeTime at={entry.at} />
          {entry.sample && <Badge variant="outline">Sample</Badge>}
        </p>
      </div>
    </li>
  )
}
