"use client"

import { useState } from "react"
import Link from "next/link"
import { useMutation } from "convex/react"
import { IconBell } from "@tabler/icons-react"
import { api } from "../../../../convex/_generated/api"
import { useWorkspace, useWorkspaceQuery, useRunAction } from "../kit/workspace"
import { NotificationFeed } from "../notifications/feed"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Button } from "@/components/ui/button"

export function NotificationBell() {
  const [open, setOpen] = useState(false)
  const { businessId } = useWorkspace()
  const data = useWorkspaceQuery(api.notifications.queries.recent, {})
  const mark = useMutation(api.notifications.mutations.markAllRead)
  const run = useRunAction()
  const count = data?.capped ? "100+" : String(data?.unread ?? 0)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label={`Notifications, ${count} unread`} className="relative grid size-10 shrink-0 place-items-center rounded-md hover:bg-muted md:size-9">
        <IconBell size={19} aria-hidden />
        {!!data?.unread && <span aria-hidden className="absolute top-0 right-0 rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">{count}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[70dvh] w-[min(24rem,calc(100vw-2rem))] overflow-y-auto text-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">Notifications</h2>
          <Button size="sm" variant="ghost" disabled={!data?.unread} onClick={() => run(() => mark({ businessId }))}>
            Mark all read
          </Button>
        </div>
        {!data && <p className="py-2 text-muted-foreground">Loading…</p>}
        {data && !data.items.length && <p className="py-2 text-muted-foreground">No notifications yet.</p>}
        {data && <NotificationFeed items={data.items.map(item => ({
          ...item, unread: item.readAt === undefined && item._creationTime > data.readThrough,
        }))} onNavigate={() => setOpen(false)} />}
        <Link className="mt-4 inline-block font-medium underline underline-offset-4" href="/dashboard/notifications" onClick={() => setOpen(false)}>
          View all notifications
        </Link>
      </PopoverContent>
    </Popover>
  )
}
