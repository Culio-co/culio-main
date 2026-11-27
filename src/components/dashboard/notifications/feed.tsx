"use client"

import Link from "next/link"
import { useMutation } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import type { Doc } from "../../../../convex/_generated/dataModel"
import { useRunAction, useWorkspace } from "../kit/workspace"

type Alert = Doc<"notifications"> & { unread: boolean }

export function NotificationFeed({ items, onNavigate }: { items: Alert[]; onNavigate?: () => void }) {
  const { businessId, business } = useWorkspace()
  const mark = useMutation(api.notifications.mutations.markRead)
  const run = useRunAction()
  const days = new Map<string, Alert[]>()
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: business.timezone })
  const time = new Intl.DateTimeFormat(undefined, { timeStyle: "short", timeZone: business.timezone })
  for (const item of items) {
    const day = date.format(item.createdAt)
    if (!days.has(day)) days.set(day, [])
    days.get(day)!.push(item)
  }

  return [...days].map(([day, rows]) => (
    <section key={day}>
      <h2 className="px-3 pb-1 pt-4 text-xs font-medium text-muted-foreground">{day}</h2>
      <ul className="divide-y rounded-md border">
        {rows.map(item => (
          <li key={item._id} data-defer-row={items.length > 25 ? true : undefined}>
            <Link
              href={item.href}
              className={`block px-3 py-2.5 hover:bg-muted ${item.unread ? "bg-muted/50" : ""}`}
              onClick={() => {
                if (item.unread) void run(() => mark({ businessId, notificationId: item._id }))
                onNavigate?.()
              }}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className={item.unread ? "font-semibold" : "font-medium"}>
                  {item.unread && <><span aria-hidden className="mr-2 inline-block size-1.5 rounded-full bg-primary align-middle" /><span className="sr-only">Unread. </span></>}
                  {item.title}
                </span>
                <time className="shrink-0 text-xs text-muted-foreground" dateTime={new Date(item.createdAt).toISOString()}>
                  {time.format(item.createdAt)}
                </time>
              </div>
              {item.body && <p className="mt-1 text-sm text-muted-foreground">{item.body}</p>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  ))
}
