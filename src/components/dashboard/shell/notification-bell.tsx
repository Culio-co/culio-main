"use client"

import { useMutation } from "convex/react"
import { useState, type RefObject } from "react"

import { api } from "../../../../convex/_generated/api"
import { useRunAction, useWorkspace, useWorkspaceQueryOutcome } from "../kit/workspace"
import { NotificationPopover } from "../notifications/popover"

type NotificationBellProps = {
  anchor: RefObject<HTMLElement | null>
}

export function NotificationBell({ anchor }: NotificationBellProps) {
  const [attempt, setAttempt] = useState(0)

  // Remount the query on retry and reopen the popover for its result.
  return (
    <WorkspaceNotificationBell
      key={attempt}
      anchor={anchor}
      retry={() => setAttempt((value) => value + 1)}
      reopen={attempt > 0}
    />
  )
}

function WorkspaceNotificationBell({
  anchor,
  retry,
  reopen,
}: NotificationBellProps & {
  retry: () => void
  reopen: boolean
}) {
  const { businessId, now } = useWorkspace()
  const outcome = useWorkspaceQueryOutcome(api.notifications.queries.recent, {})
  const markAllRead = useMutation(api.notifications.mutations.markAllRead)
  const markRead = useMutation(api.notifications.mutations.markRead)
  const run = useRunAction()

  return (
    <NotificationPopover
      anchor={anchor}
      initialOpen={reopen}
      outcome={outcome}
      now={now}
      retry={retry}
      onMarkAllRead={() => void run(() => markAllRead({ businessId }))}
      onMarkRead={(notificationId) => void run(() => markRead({ businessId, notificationId }))}
    />
  )
}
