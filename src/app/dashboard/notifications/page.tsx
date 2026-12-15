"use client"

import { useState } from "react"
import Link from "next/link"
import { useMutation } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import { Button, buttonVariants } from "@/components/ui/button"
import { IconBell, IconChecks, IconSettings } from "@tabler/icons-react"
import { EmptyState, ListSkeleton, PageBody, PageHeader } from "@/components/dashboard/kit"
import { useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit/workspace"
import { NotificationFeed } from "@/components/dashboard/notifications/feed"

const filterClass = "inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-primary/8 aria-pressed:font-medium aria-pressed:text-primary"

export default function NotificationsPage() {
  const [unreadOnly, setUnreadOnly] = useState(false)
  const { businessId } = useWorkspace()
  const feed = useWorkspacePaginatedQuery(api.notifications.queries.list, { unreadOnly })
  const recent = useWorkspaceQuery(api.notifications.queries.recent, {})
  const mark = useMutation(api.notifications.mutations.markAllRead)
  const run = useRunAction()

  return (
    <PageBody>
      <PageHeader
        title="Notifications"
        description="Workspace alerts for your team, newest first."
        actions={<>
          <Button size="md" variant="outline" disabled={!recent?.unread} onClick={() => run(() => mark({ businessId }))}>
            <IconChecks aria-hidden /> Mark all read
          </Button>
          <Link className={buttonVariants({ size: "md", variant: "outline" })} href="/dashboard/notifications/preferences">
            <IconSettings aria-hidden className="size-4" /> Preferences
          </Link>
        </>}
      />
      <div className="grid w-full max-w-3xl gap-5">
        <div className="inline-flex w-fit gap-0.5 rounded-lg border border-edge bg-card p-0.5 shadow-xs">
          <button type="button" className={filterClass} aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>All</button>
          <button type="button" className={filterClass} aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>
            Unread
            {!!recent?.unread && <span aria-hidden className="rounded-full bg-primary/10 px-1.5 text-xs text-primary tabular-nums">{recent.unread > 99 ? "99+" : recent.unread}</span>}
          </button>
        </div>
        {feed.status === "LoadingFirstPage" ? <ListSkeleton label="Loading notifications…" /> :
          !feed.results.length && <EmptyState
            icon={<IconBell aria-hidden />}
            title={unreadOnly ? "You’re all caught up." : "No notifications yet."}
            body={unreadOnly ? "There are no unread notifications." : "New workspace alerts will appear here."}
            actions={unreadOnly
              ? <Button size="md" variant="outline" onClick={() => setUnreadOnly(false)}>Show all notifications</Button>
              : <Link className={buttonVariants({ size: "md", variant: "outline" })} href="/dashboard/notifications/preferences">Review preferences</Link>} />}
        <NotificationFeed items={feed.results} />
        {(feed.status === "CanLoadMore" || feed.status === "LoadingMore") && (
          <div className="flex justify-center">
            <Button size="md" variant="outline" loading={feed.status === "LoadingMore"} loadingText="Loading…" onClick={() => feed.loadMore(25)}>
              Load more
            </Button>
          </div>
        )}
      </div>
    </PageBody>
  )
}
