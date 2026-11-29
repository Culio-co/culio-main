"use client"

import { Tabs } from "@base-ui/react/tabs"
import {
  IconAddressBook,
  IconAdjustmentsHorizontal,
  IconBell,
  IconBolt,
  IconBoltOff,
  IconClock,
  IconClockExclamation,
  IconCreditCard,
  IconDots,
  IconFileExport,
  IconFileImport,
  IconGauge,
  IconMessageCircle,
  IconMessageDollar,
  IconPlugOff,
  IconSpeakerphone,
  IconUserCheck,
  IconUserPlus,
  IconUsers,
  IconVectorBezier2,
  type Icon,
} from "@tabler/icons-react"
import type { FunctionReturnType } from "convex/server"
import { intlFormatDistance } from "date-fns"
import Link from "next/link"
import { useState, type RefObject } from "react"

import { ProfileAvatar } from "@/components/ui/avatar"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

import type { api } from "../../../../convex/_generated/api"
import { usageMeterLabels } from "../../../../convex/lib/plans"
import { DashboardProblem, ListSkeleton } from "../kit/states"

type Recent = FunctionReturnType<typeof api.notifications.queries.recent>
type Notification = Recent["items"][number] & { unread: boolean }

const filters = [
  { value: "all", label: "All" },
  { value: "unread", label: "Unread" },
] as const

const recentLimit = 25
const popoverInset = 6

const notificationIcons: Partial<Record<string, Icon>> = {
  "enquiry.new": IconMessageCircle,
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
  [`usage_limit:${usageMeterLabels.contacts.toLowerCase()}`]: IconAddressBook,
  [`usage_limit:${usageMeterLabels.seats.toLowerCase()}`]: IconUsers,
  [`usage_limit:${usageMeterLabels.activeAutomations.toLowerCase()}`]: IconBolt,
}

type NotificationPopoverProps = {
  anchor: RefObject<HTMLElement | null>
  initialOpen: boolean
  outcome: Recent | Error | undefined
  now: number
  retry: () => void
  onMarkAllRead: () => void
  onMarkRead: (id: Notification["_id"]) => void
}

export function NotificationPopover({
  anchor,
  initialOpen,
  outcome,
  now,
  retry,
  onMarkAllRead,
  onMarkRead,
}: NotificationPopoverProps) {
  const [open, setOpen] = useState(initialOpen)
  const data = outcome instanceof Error ? undefined : outcome
  const count = data?.capped ? "100+" : String(data?.unread ?? 0)
  const items = data?.items.map((item) => ({
    ...item,
    unread: item.readAt === undefined && item._creationTime > data.readThrough,
  })) ?? []
  const unread = items.filter((item) => item.unread)
  const close = () => setOpen(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={data ? `Notifications, ${count} unread` : "Notifications"}
        // Extend the fill through the border to match the avatar's visible height.
        render={
          <Button
            variant="secondary"
            size="icon-lg"
          />
        }
      >
        <svg viewBox="0 0 24 24" className="size-5.5" aria-hidden="true">
          <use href="/assets/icons/top-bar/notifications.svg#icon" />
        </svg>
        {!!data?.unread && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 right-1 grid h-3.5 min-w-3.5 place-items-center
                       rounded-full bg-primary px-0.75 text-[0.625rem] leading-none font-medium text-primary-foreground tabular-nums"
          >
            {count}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent
        anchor={anchor}
        align="end"
        alignOffset={popoverInset}
        sideOffset={popoverInset}
        collisionAvoidance={{ side: "none", align: "shift" }}
        className="max-h-(--available-height) w-[min(23rem,calc(100vw-2rem))] gap-0 rounded-[1.125rem] bg-muted p-1 text-sm
                   shadow-[0_2px_6px_rgb(0_0_0/6%),0_16px_40px_-12px_rgb(0_0_0/14%)] motion-reduce:animate-none"
      >
        <div className="flex min-h-0 flex-col overflow-hidden rounded-[0.875rem] border border-border bg-popover">
          <header className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-2.5 pb-1.5">
            <PopoverTitle className="text-base font-medium tracking-tight">
              Notifications
            </PopoverTitle>
            <Button
              aria-label="Mark all notifications as read"
              size="sm"
              variant="ghost"
              disabled={!data?.unread}
              className="rounded-md px-1 font-normal text-muted-foreground hover:bg-transparent"
              onClick={onMarkAllRead}
            >
              Mark as read
            </Button>
          </header>
          <Tabs.Root defaultValue="all" className="flex min-h-0 flex-col">
            <Tabs.List
              aria-label="Notification filters"
              activateOnFocus
              className="flex shrink-0 gap-2 border-b border-border px-3.5"
            >
              {filters.map(({ value, label }) => (
                <Tabs.Tab
                  key={value}
                  value={value}
                  className="group relative cursor-pointer rounded-t-md px-1 pb-1.5 outline-none
                             after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:content-['']
                             focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-active:after:bg-primary"
                >
                  <span
                    className="block min-w-14 rounded-lg px-3 py-1.5 text-center transition-colors group-hover:bg-muted
                               group-data-active:bg-primary/15 group-data-active:text-orange-700 motion-reduce:transition-none
                               dark:group-data-active:text-primary"
                  >
                    {label}
                  </span>
                </Tabs.Tab>
              ))}
            </Tabs.List>
            {filters.map(({ value }) => {
              const isUnreadTab = value === "unread"
              const rows = isUnreadTab ? unread : items
              const hasMore = isUnreadTab
                ? data?.capped || unread.length < (data?.unread ?? 0)
                : items.length >= recentLimit

              const emptyMessage = value === "all"
                ? "No notifications yet."
                : data?.unread
                  ? "Open View all to see older unread notifications."
                  : "You’re all caught up."

              return (
                <Tabs.Panel
                  key={value}
                  value={value}
                  className="min-h-0 max-h-[min(27rem,60dvh)] overflow-y-auto overscroll-contain px-2.5 py-2 outline-none
                             focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  {outcome instanceof Error ? (
                    <DashboardProblem
                      error={outcome}
                      retry={retry}
                      title="Notifications couldn’t load"
                      className="[&_h2]:font-medium"
                    />
                  ) : !data ? (
                    <ListSkeleton label="Loading notifications…" rows={2} />
                  ) : rows.length ? (
                    <>
                      <ul className="space-y-1">
                        {rows.map((item) => (
                          <NotificationRow
                            key={item._id}
                            item={item}
                            now={now}
                            onMarkRead={onMarkRead}
                            onNavigate={close}
                          />
                        ))}
                      </ul>
                      <p className="px-2 pt-3 pb-2 text-muted-foreground">
                        {hasMore ? "Showing recent notifications" : "That’s all for now"}
                      </p>
                    </>
                  ) : (
                    <p role="status" className="px-2 py-4 text-muted-foreground">
                      {emptyMessage}
                    </p>
                  )}
                </Tabs.Panel>
              )
            })}
          </Tabs.Root>
        </div>
        <footer className="flex shrink-0 items-center justify-between gap-2 px-1 pt-0.5">
          <Link
            href="/dashboard/notifications/preferences"
            onClick={close}
            className="flex min-h-9 items-center gap-2 rounded-xl px-2 text-foreground hover:bg-background/75
                       focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <IconAdjustmentsHorizontal className="size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            Notification Settings
          </Link>
          <Link
            href="/dashboard/notifications"
            onClick={close}
            aria-label="View all notifications"
            className="flex min-h-9 shrink-0 items-center rounded-xl px-2 text-xs text-muted-foreground
                       hover:bg-background/75 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            View all
          </Link>
        </footer>
      </PopoverContent>
    </Popover>
  )
}

type NotificationRowProps = {
  item: Notification
  now: number
  onMarkRead: (id: Notification["_id"]) => void
  onNavigate: () => void
}

function NotificationRow({ item, now, onMarkRead, onNavigate }: NotificationRowProps) {
  const canReply =
    (item.type === "hot_lead" || item.type === "enquiry.new") &&
    item.href.startsWith("/dashboard/inbox/")
  const timestamp = new Date(item.createdAt).toISOString()

  function navigate() {
    if (item.unread) onMarkRead(item._id)
    onNavigate()
  }

  return (
    <li
      className={cn(
        "relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2.5 rounded-xl p-2 hover:bg-muted/75",
        canReply && "bg-muted/75",
      )}
    >
      <NotificationIcon item={item} />
      <Link
        href={item.href}
        onClick={navigate}
        title={item.title}
        className="min-w-0 rounded-sm outline-none after:absolute after:inset-0 after:rounded-xl after:content-['']
                   focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
      >
        {item.unread && <span className="sr-only">Unread. </span>}
        <span className="block truncate font-medium text-foreground">{item.title}</span>
        {item.body && (
          <span className="mt-0.5 line-clamp-2 wrap-break-word text-muted-foreground">
            {item.body}
          </span>
        )}
        <span className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          {item.unread && <span aria-hidden="true" className="size-1 shrink-0 rounded-full bg-primary" />}
          <time dateTime={timestamp} title={timestamp}>
            {intlFormatDistance(item.createdAt, Math.max(now, item.createdAt), {
              style: "narrow",
              locale: "en",
            })}
          </time>
        </span>
      </Link>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          aria-label={`Actions for ${item.title}`}
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="relative z-10 -mt-1 -mr-1 rounded-lg text-muted-foreground"
            />
          }
        >
          <IconDots className="size-5" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto rounded-lg p-1">
          <DropdownMenuItem
            className="rounded-md"
            render={<Link href={item.href} onClick={navigate} />}
          >
            Open notification
          </DropdownMenuItem>
          {item.unread && (
            <DropdownMenuItem className="rounded-md" onClick={() => onMarkRead(item._id)}>
              Mark as read
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {canReply && (
        <Link
          href={item.href}
          onClick={navigate}
          className={buttonVariants({
            size: "sm",
            className: "relative z-10 col-start-2 mt-2.5 w-fit rounded-lg px-4 font-normal",
          })}
        >
          Reply
        </Link>
      )}
    </li>
  )
}

function NotificationIcon({ item }: { item: Notification }) {
  if (item.type === "hot_lead") {
    return <ProfileAvatar seed={item.body || item._id} className="size-8" aria-hidden="true" />
  }

  const isCampaign = /^campaign[._]/.test(item.type)
  const isTemplate = /^template[._]/.test(item.type)
  let iconKey = item.type

  // Usage limit records include the meter name in the title.
  if (item.type === "usage_limit") {
    const meter = item.title.toLowerCase().split(" for ").at(-1)
    const meterKey = `${item.type}:${meter}`
    if (Object.hasOwn(notificationIcons, meterKey)) iconKey = meterKey
  }

  const categoryIcon = Object.hasOwn(notificationIcons, iconKey)
    ? notificationIcons[iconKey]
    : undefined
  const Icon = isCampaign
    ? IconSpeakerphone
    : isTemplate
      ? IconVectorBezier2
      : categoryIcon ?? IconBell

  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-8 place-items-center rounded-lg",
        isCampaign || isTemplate
          ? "bg-linear-to-b text-white ring-1 ring-black/10 ring-inset shadow-[inset_0_1px_1px_rgb(255_255_255/35%),inset_0_-2px_3px_rgb(0_0_0/14%)]"
          : "bg-muted text-muted-foreground",
        isCampaign && "from-sky-400 to-sky-600",
        isTemplate && "from-orange-500 to-orange-600",
      )}
    >
      <Icon className="size-4.5" stroke={1.8} />
    </span>
  )
}
