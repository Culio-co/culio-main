"use client"

import Link from "next/link"
import { useMutation } from "convex/react"
import {
  IconAddressBook, IconBell, IconBoltOff, IconClock, IconClockExclamation, IconCreditCard, IconFileExport, IconFileImport, IconFlame,
  IconGauge, IconMessageCircle, IconMessageDollar, IconPlugOff, IconSpeakerphone, IconUserCheck, IconUserPlus, IconVectorBezier2,
  type Icon,
} from "@tabler/icons-react"
import { api } from "../../../../convex/_generated/api"
import type { Doc } from "../../../../convex/_generated/dataModel"
import { cn } from "@/lib/utils"
import { RelativeTime } from "../kit/presentation"
import { useRunAction, useWorkspace } from "../kit/workspace"

type Alert = Doc<"notifications"> & { unread: boolean }

const icons: Partial<Record<string, Icon>> = {
  "enquiry.new": IconMessageCircle,
  hot_lead: IconFlame,
  conversation_assigned: IconUserCheck,
  sla_breached: IconClockExclamation,
  follow_up_due: IconClock,
  billing_issue: IconCreditCard,
  low_sms_credits: IconMessageDollar,
  usage_limit: IconGauge,
  automation_failure: IconBoltOff,
  channel_disconnected: IconPlugOff,
  import_completed: IconFileImport,
  export_ready: IconFileExport,
  contacts_bulk_completed: IconAddressBook,
  member_joined: IconUserPlus,
}

function iconFor(type: string) {
  if (/^campaign[._]/.test(type)) return IconSpeakerphone
  if (/^template[._]/.test(type)) return IconVectorBezier2
  return (Object.hasOwn(icons, type) ? icons[type] : undefined) ?? IconBell
}

export function NotificationFeed({ items, onNavigate }: { items: Alert[]; onNavigate?: () => void }) {
  const { businessId, business } = useWorkspace()
  const mark = useMutation(api.notifications.mutations.markRead)
  const run = useRunAction()
  const days = new Map<string, Alert[]>()
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: business.timezone })
  for (const item of items) {
    const day = date.format(item.createdAt)
    if (!days.has(day)) days.set(day, [])
    days.get(day)!.push(item)
  }

  return [...days].map(([day, rows]) => (
    <section key={day} className="grid gap-2">
      <h2 className="px-1 text-xs font-medium tracking-wider text-muted-foreground uppercase">{day}</h2>
      <ul className="divide-y divide-edge overflow-hidden rounded-xl border border-edge bg-card">
        {rows.map(item => {
          const ItemIcon = iconFor(item.type)
          return <li key={item._id} data-defer-row={items.length > 25 ? true : undefined}>
            <Link
              href={item.href}
              className={cn(
                "grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 px-4 py-3.5 transition-colors hover:bg-muted/35",
                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                item.unread && "bg-primary/3",
              )}
              onClick={() => {
                if (item.unread) void run(() => mark({ businessId, notificationId: item._id }))
                onNavigate?.()
              }}
            >
              <span aria-hidden className={cn("grid size-9 place-items-center rounded-lg",
                item.unread ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>
                <ItemIcon className="size-4.5" stroke={1.8} />
              </span>
              <span className="grid min-w-0 gap-0.5">
                <span className={cn("text-sm wrap-break-word", item.unread ? "font-semibold" : "font-medium")}>
                  {item.unread && <span className="sr-only">Unread. </span>}
                  {item.title}
                </span>
                {item.body && <span className="line-clamp-2 text-sm wrap-break-word text-muted-foreground">{item.body}</span>}
              </span>
              <span className="flex shrink-0 items-center gap-2 pt-0.5 text-xs text-muted-foreground">
                <RelativeTime at={item.createdAt} />
                {item.unread && <span aria-hidden className="size-2 rounded-full bg-primary" />}
              </span>
            </Link>
          </li>
        })}
      </ul>
    </section>
  ))
}
