"use client"

import type { FunctionReturnType } from "convex/server"
import { intlFormatDistance } from "date-fns"
import Link from "next/link"
import { useState, type RefObject } from "react"

import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

import type { api } from "../../../../convex/_generated/api"
import { DashboardProblem, ListSkeleton } from "../kit/states"

type Recent = FunctionReturnType<typeof api.notifications.queries.recent>
type Notification = Recent["items"][number] & { unread: boolean }

const popoverInset = 6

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
  const count = (data?.unread ?? 0) > 99 ? "99+" : String(data?.unread ?? 0)
  const items = data?.items.map((item) => ({
    ...item,
    unread: item.readAt === undefined && item._creationTime > data.readThrough,
  })) ?? []
  const close = () => setOpen(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={data ? `Notifications, ${count} unread` : "Notifications"}
        render={
          <Button
            variant="secondary"
            size="icon-md"
          />
        }
      >
        <svg viewBox="0 0 24 24" className="size-5.5" aria-hidden="true">
          <use href="/assets/icons/top-bar/notifications.svg#icon" />
        </svg>
        {!!data?.unread && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center
                       rounded-full bg-primary px-1 text-xs leading-none font-medium text-primary-foreground tabular-nums"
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
        className="max-h-(--available-height) w-[min(22rem,calc(100vw-2rem))] gap-0 rounded-[1.125rem] bg-muted p-1 text-sm
                   shadow-[0_2px_6px_rgb(0_0_0/6%),0_16px_40px_-12px_rgb(0_0_0/14%)] motion-reduce:animate-none"
      >
        <div className="flex min-h-0 flex-col overflow-hidden rounded-[0.875rem] border border-border bg-popover dark:bg-card">
          <PopoverTitle className="shrink-0 px-4 pt-3.5 pb-1 text-[0.8125rem] font-normal text-muted-foreground">
            Notifications
          </PopoverTitle>

          <div className="min-h-0 max-h-[min(26rem,60dvh)] overflow-y-auto overscroll-contain px-1.5 pb-1.5">
            {outcome instanceof Error ? (
              <DashboardProblem
                error={outcome}
                retry={retry}
                title="Notifications couldn’t load"
                className="px-2.5 py-2 [&_h2]:font-medium"
              />
            ) : !data ? (
              <div className="px-2.5 py-2">
                <ListSkeleton bare label="Loading notifications…" rows={2} />
              </div>
            ) : items.length ? (
              <ul>
                {items.map((item) => (
                  <NotificationRow
                    key={item._id}
                    item={item}
                    now={now}
                    onNavigate={() => {
                      if (item.unread) onMarkRead(item._id)
                      close()
                    }}
                  />
                ))}
              </ul>
            ) : (
              <p role="status" className="px-2.5 py-3 text-muted-foreground">
                You’re all caught up.
              </p>
            )}
          </div>
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-2 px-1 pt-0.5">
          <button
            type="button"
            disabled={!data?.unread}
            onClick={onMarkAllRead}
            className="flex min-h-9 cursor-pointer items-center rounded-xl px-2 text-primary outline-none hover:bg-background/75
                       disabled:cursor-default disabled:text-muted-foreground disabled:hover:bg-transparent"
          >
            Mark all as read
          </button>
          <Link
            href="/dashboard/notifications"
            onClick={close}
            aria-label="View all notifications"
            className="flex min-h-9 shrink-0 items-center rounded-xl px-2 text-muted-foreground outline-none
                       hover:bg-background/75 hover:text-foreground"
          >
            View all
          </Link>
        </footer>
      </PopoverContent>
    </Popover>
  )
}

function NotificationRow({
  item,
  now,
  onNavigate,
}: {
  item: Notification
  now: number
  onNavigate: () => void
}) {
  const timestamp = new Date(item.createdAt).toISOString()

  return (
    <li>
      <Link
        href={item.href}
        onClick={onNavigate}
        className="grid grid-cols-[0.5rem_minmax(0,1fr)] gap-x-2.5 rounded-xl px-2.5 py-2.5 outline-none
                   hover:bg-muted/70"
      >
        <span aria-hidden="true" className={cn("mt-1.5 size-2 rounded-[0.1875rem] bg-primary", !item.unread && "invisible")} />
        <span className="min-w-0">
          {item.unread && <span className="sr-only">Unread. </span>}
          <span className="block wrap-break-word text-foreground">{item.title}</span>
          {item.body && (
            <span className="mt-0.5 line-clamp-2 block wrap-break-word text-muted-foreground">{item.body}</span>
          )}
          <time
            dateTime={timestamp}
            title={timestamp}
            className="mt-1 block text-[0.8125rem] text-muted-foreground first-letter:uppercase"
          >
            {intlFormatDistance(item.createdAt, Math.max(now, item.createdAt), { locale: "en" })}
          </time>
        </span>
      </Link>
    </li>
  )
}
