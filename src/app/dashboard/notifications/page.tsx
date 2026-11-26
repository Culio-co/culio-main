"use client"

import { useState } from "react"
import Link from "next/link"
import { useMutation } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import { Button, buttonVariants } from "@/components/ui/button"
import { EmptyState, ListSkeleton } from "@/components/dashboard/kit"
import { useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit/workspace"
import { NotificationFeed } from "@/components/dashboard/notifications/feed"

export default function NotificationsPage() {
  const [unreadOnly, setUnreadOnly] = useState(false)
  const { businessId } = useWorkspace()
  const feed = useWorkspacePaginatedQuery(api.notifications.queries.list, { unreadOnly })
  const recent = useWorkspaceQuery(api.notifications.queries.recent, {})
  const mark = useMutation(api.notifications.mutations.markAllRead)
  const run = useRunAction()

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Notifications</h1>
        <Link className="text-sm font-medium underline underline-offset-4" href="/dashboard/notifications/preferences">Preferences</Link>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={unreadOnly ? "outline" : "secondary"} aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>All</Button>
        <Button variant={unreadOnly ? "secondary" : "outline"} aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>Unread</Button>
        <Button className="ml-auto" variant="ghost" disabled={!recent?.unread} onClick={() => run(() => mark({ businessId }))}>
          Mark all read
        </Button>
      </div>
      {feed.status === "LoadingFirstPage" ? <ListSkeleton label="Loading notifications…" /> :
        !feed.results.length && <EmptyState
          title={unreadOnly ? "You’re all caught up." : "No notifications yet."}
          body={unreadOnly ? "There are no unread notifications." : "New workspace alerts will appear here."}
          actions={unreadOnly
            ? <Button variant="outline" onClick={() => setUnreadOnly(false)}>Show all notifications</Button>
            : <Link className={buttonVariants({ variant: "outline" })} href="/dashboard/notifications/preferences">Review preferences</Link>} />}
      <NotificationFeed items={feed.results} />
      {(feed.status === "CanLoadMore" || feed.status === "LoadingMore") && (
        <Button variant="outline" disabled={feed.status === "LoadingMore"} onClick={() => feed.loadMore(25)}>
          {feed.status === "LoadingMore" ? "Loading…" : "Load more"}
        </Button>
      )}
    </div>
  )
}
