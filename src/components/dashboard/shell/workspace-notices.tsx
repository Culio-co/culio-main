"use client"

import { useConvexConnectionState } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { usePathname } from "next/navigation"
import { useEffect } from "react"
import { toast } from "sonner"

import { deepLinks } from "@/lib/dashboard/deep-links"
import { isActive } from "@/lib/dashboard/nav"

import { api } from "../../../../convex/_generated/api"
import { BillingNotices } from "../billing/notices"
import { NoticeToast } from "../kit/notice-toast"
import { useWorkspace, useWorkspaceQueryOutcome } from "../kit/workspace"

type Workspace = NonNullable<FunctionReturnType<typeof api.workspace.queries.current>["active"]>
const threeDaysMs = 3 * 86_400_000

/** Workspace-wide notices, shown as toasts once per session. Render after the `<Toaster />`. */
export function WorkspaceNotices({
  channels,
  billingNoticesAvailable,
}: {
  channels: Workspace["channelsSummary"]
  billingNoticesAvailable?: boolean
}) {
  const { business, businessId, can, entitlements, now } = useWorkspace()
  const pathname = usePathname()
  const canCheckTemplates = isActive(pathname, "/dashboard/campaigns") && can("templates.manage")
  const pendingTemplates = useWorkspaceQueryOutcome(
    api.templates.queries.list,
    canCheckTemplates
      ? { status: "submitted", paginationOpts: { cursor: null, numItems: 1 } }
      : "skip",
  )

  const disconnectedChannel =
    channels.find(({ type, status }) => type === "whatsapp" && status === "disconnected") ??
    channels.find(({ status }) => status === "disconnected")
  const channelName = disconnectedChannel?.type === "whatsapp" ? "WhatsApp" : "SMS"
  const trialEnding =
    entitlements.plan === "trial" && (entitlements.trialEndsAt ?? Infinity) - now <= threeDaysMs

  return (
    <>
      <ConnectionToast />
      <NoticeToast
        slot={`${businessId}:deletion`}
        notice={
          business.deletionRequestedAt !== undefined
            ? {
                version: String(business.deletionRequestedAt),
                severity: "warning",
                message: "This workspace is read-only while support reviews its deletion request.",
              }
            : null
        }
      />

      <BillingNotices ready={billingNoticesAvailable === true} />

      <NoticeToast
        slot={`${businessId}:channel`}
        notice={
          disconnectedChannel
            ? {
                version: disconnectedChannel.type,
                severity: "critical",
                message: `${channelName} is disconnected. Campaigns and inbox replies may be paused.`,
                action: can("channels.manage")
                  ? {
                      label: "Reconnect",
                      href: disconnectedChannel.type === "whatsapp" ? deepLinks.whatsapp : deepLinks.sms,
                    }
                  : undefined,
              }
            : null
        }
      />
      <NoticeToast
        slot={`${businessId}:trial`}
        notice={
          trialEnding
            ? entitlements.status === "trial_expired"
              ? { version: "expired", severity: "warning", message: "Your trial has ended." }
              : { version: "ending", severity: "warning", message: "Your trial ends soon." }
            : null
        }
      />
      <NoticeToast
        slot={`${businessId}:pending-templates`}
        notice={
          // Only checked on campaign pages, so elsewhere the answer is unknown rather than "none".
          !canCheckTemplates || pendingTemplates === undefined || pendingTemplates instanceof Error
            ? undefined
            : pendingTemplates.page.length > 0
              ? {
                  version: "pending",
                  severity: "info",
                  message: "Your WhatsApp template is pending approval.",
                  action: { label: "View templates", href: "/dashboard/templates" },
                }
              : null
        }
      />
    </>
  )
}

/** A live status rather than a one-time notice: it stays up until the connection is back. */
function ConnectionToast() {
  const { isWebSocketConnected, hasEverConnected } = useConvexConnectionState()
  const reconnecting = !isWebSocketConnected && hasEverConnected

  useEffect(() => {
    if (!reconnecting) return
    toast.loading("Reconnecting…", { id: "connection", duration: Infinity })
    return () => {
      toast.dismiss("connection")
    }
  }, [reconnecting])

  return null
}
