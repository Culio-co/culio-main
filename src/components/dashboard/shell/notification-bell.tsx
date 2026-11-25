"use client"

import Link from "next/link"
import { useMutation } from "convex/react"
import { IconBell } from "@tabler/icons-react"
import { api } from "../../../../convex/_generated/api"
import { useWorkspace, useWorkspaceQuery, useRunAction } from "../kit/workspace"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Button } from "@/components/ui/button"

export function NotificationBell() {
  const { businessId, business } = useWorkspace()
  const data = useWorkspaceQuery(api.notifications.queries.recent, {})
  const mark = useMutation(api.notifications.mutations.markAllRead)
  const run = useRunAction()
  const days = new Map<string, NonNullable<typeof data>["items"]>()
  for (const n of data?.items ?? []) {
    const day = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: business.timezone }).format(
      n.createdAt,
    )
    days.set(day, [...(days.get(day) ?? []), n])
  }
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Notifications, ${data?.unread ?? 0} unread`}
        className="flex items-center gap-1 rounded p-2"
      >
        <IconBell size={19} />
        {!!data?.unread && (
          <span>
            {data.unread}
            {data.capped && "+"}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent className="max-h-[70dvh] w-72 overflow-y-auto">
        <h2 className="font-semibold">Notifications</h2>
        {!data ? (
          <p>Loading…</p>
        ) : !data.items.length ? (
          <p>No notifications yet.</p>
        ) : (
          <>
            <Button variant="outline" disabled={!data.unread} onClick={() => run(() => mark({ businessId }))}>
              Mark all read
            </Button>
            {[...days].map(([day, items]) => (
              <section key={day}>
                <h3 className="my-2 text-xs text-muted-foreground">{day}</h3>
                {items.map((n) => (
                  <Link key={n._id} href={n.href} className="block border-t py-2">
                    {!n.readAt && n.createdAt > data.readThrough && <span className="sr-only">Unread. </span>}
                    {n.title}
                    {n.body && <small className="block">{n.body}</small>}
                  </Link>
                ))}
              </section>
            ))}
          </>
        )}
      </PopoverContent>
    </Popover>
  )
}
