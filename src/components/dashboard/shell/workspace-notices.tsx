"use client"

import { useConvexConnectionState } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { deepLinks } from "@/lib/dashboard/deep-links"
import { isActive } from "@/lib/dashboard/nav"

import { api } from "../../../../convex/_generated/api"
import { BillingNotices } from "../billing/notices"
import { SystemBanner } from "../kit/presentation"
import { useWorkspace, useWorkspaceQueryOutcome } from "../kit/workspace"

type Workspace = NonNullable<FunctionReturnType<typeof api.workspace.queries.current>["active"]>
const threeDaysMs = 3 * 86_400_000

export function WorkspaceNotices({
  channels,
  billingNoticesAvailable,
}: {
  channels: Workspace["channelsSummary"]
  billingNoticesAvailable?: boolean
}) {
  const { business, can, entitlements, now } = useWorkspace()
  const pathname = usePathname()
  const connection = useConvexConnectionState()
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
  const trialEnding =
    entitlements.plan === "trial" && (entitlements.trialEndsAt ?? Infinity) - now <= threeDaysMs
  const hasPendingTemplates =
    pendingTemplates && !(pendingTemplates instanceof Error) && pendingTemplates.page.length > 0

  return (
    <>
      {!connection.isWebSocketConnected && connection.hasEverConnected && (
        <SystemBanner>Reconnecting…</SystemBanner>
      )}
      {business.deletionRequestedAt !== undefined && (
        <SystemBanner severity="warning">
          This workspace is read-only while support reviews its deletion request.
        </SystemBanner>
      )}

      <BillingNotices ready={billingNoticesAvailable === true} />

      {disconnectedChannel && (
        <ChannelNotice type={disconnectedChannel.type} canReconnect={can("channels.manage")} />
      )}
      {trialEnding && (
        <SystemBanner severity="warning">
          {entitlements.status === "trial_expired"
            ? "Your trial has ended."
            : "Your trial ends soon."}
        </SystemBanner>
      )}
      {hasPendingTemplates && (
        <SystemBanner>
          Your WhatsApp template is pending approval.{" "}
          <Link href="/dashboard/templates" className="underline underline-offset-4">
            View templates
          </Link>
        </SystemBanner>
      )}
    </>
  )
}

function ChannelNotice({
  type,
  canReconnect,
}: {
  type: Workspace["channelsSummary"][number]["type"]
  canReconnect: boolean
}) {
  const isWhatsApp = type === "whatsapp"

  return (
    <SystemBanner severity="critical">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>
          {isWhatsApp ? "WhatsApp" : "SMS"} is disconnected. Campaigns and inbox replies may be
          paused.
        </span>
        {canReconnect && (
          <>
            <Link
              className="font-medium underline"
              href={isWhatsApp ? deepLinks.whatsapp : deepLinks.sms}
            >
              Reconnect
            </Link>
            <Link className="underline" href="/dashboard/channels">
              View setup
            </Link>
          </>
        )}
      </div>
    </SystemBanner>
  )
}
