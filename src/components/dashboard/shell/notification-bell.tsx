"use client"

import { useState } from "react"
import Link from "next/link"
import { useMutation } from "convex/react"
import { IconBell } from "@tabler/icons-react"
import { api } from "../../../../convex/_generated/api"
import { useWorkspace, useWorkspaceQueryOutcome, useRunAction } from "../kit/workspace"
import { DashboardProblem, ListSkeleton } from "../kit/states"
import { NotificationFeed } from "../notifications/feed"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Button } from "@/components/ui/button"

export function NotificationBell() {
  const [attempt, setAttempt] = useState(0)
  return <Bell key={attempt} retry={() => setAttempt(value => value + 1)} reopen={attempt > 0} />
}

function Bell({ retry, reopen }: { retry: () => void; reopen: boolean }) {
  const [open, setOpen] = useState(reopen)
  const { businessId } = useWorkspace()
  const outcome = useWorkspaceQueryOutcome(api.notifications.queries.recent, {})
  const data = outcome instanceof Error ? undefined : outcome
  const mark = useMutation(api.notifications.mutations.markAllRead)
  const run = useRunAction()
  const count = data?.capped ? "100+" : String(data?.unread ?? 0)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label={data ? `Notifications, ${count} unread` : "Notifications"} className="relative grid size-10 shrink-0 place-items-center rounded-md hover:bg-muted md:size-9">
        <IconBell className="size-4.75" aria-hidden />
        {!!data?.unread && <span aria-hidden className="absolute top-0 right-0 rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">{count}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[70dvh] w-[min(24rem,calc(100vw-2rem))] overflow-y-auto text-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">Notifications</h2>
          <Button size="sm" variant="ghost" disabled={!data?.unread} onClick={() => run(() => mark({ businessId }))}>
            Mark all read
          </Button>
        </div>
        {outcome instanceof Error
          ? <DashboardProblem error={outcome} retry={retry} title="Notifications couldn’t load" />
          : !data && <ListSkeleton label="Loading notifications…" rows={2} />}
        {data && !data.items.length && <p role="status" className="py-2 text-muted-foreground">No notifications yet.</p>}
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
