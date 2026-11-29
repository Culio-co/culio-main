"use client"

import Link from "next/link"
import { useState } from "react"

import { api } from "../../../../convex/_generated/api"
import { usageMeterLabels } from "../../../../convex/lib/plans"
import { SystemBanner, UsageBanner, useWorkspace, useWorkspaceQueryOutcome } from "../kit"

export function BillingNotices({ ready }: { ready: boolean }) {
  const { businessId, can } = useWorkspace()

  if (ready && can("billing.view")) {
    return <WorkspaceBillingNotices key={businessId} />
  }

  return <BaseNotices />
}

function BaseNotices() {
  const { can, usage, entitlements } = useWorkspace()

  return (
    <>
      {entitlements.status === "past_due" && (
        <SystemBanner severity="critical">
          We could not process your payment.{" "}
          {can("billing.manage") ? (
            <Link href="/dashboard/billing" className="underline">
              Update billing
            </Link>
          ) : (
            "Contact your workspace owner to update billing."
          )}
        </SystemBanner>
      )}
      <UsageBanner
        used={usage.contactCount}
        max={entitlements.limits.contacts ?? null}
        label="Contacts"
      />
    </>
  )
}

function WorkspaceBillingNotices() {
  const { can } = useWorkspace()
  const data = useWorkspaceQueryOutcome(api.plans.queries.notices, {})
  const [dismissed, setDismissed] = useState<string[]>([])

  if (!data || data instanceof Error) return <BaseNotices />

  const { levels, used, limits, paymentIssue, available } = data
  const canManage = can("billing.manage")
  const smsNotice = levels.smsCredits
    ? {
        key: "smsCredits",
        level: levels.smsCredits,
        text:
          available <= 0
            ? "No SMS credits are available."
            : `Only ${available.toLocaleString()} SMS credits are available.`,
        href: canManage ? "/dashboard/billing?credits=1" : "/dashboard/billing",
        action: canManage ? "Add credits" : "View billing",
      }
    : null

  // The workspace switcher shows seat usage.
  const meterKeys = ["contacts", "activeAutomations"] as const
  const quotaNotices = meterKeys.flatMap((key) => {
    const level = levels[key]
    if (!level) return []

    const percentUsed = Math.floor((used[key] / (limits[key] ?? 1)) * 100)
    return [
      {
        key,
        level,
        text:
          level === 100
            ? `${usageMeterLabels[key]} limit reached.`
            : `${usageMeterLabels[key]} are at ${percentUsed}% of the plan limit.`,
        href: "/dashboard/billing",
        action: "View usage",
      },
    ]
  })

  const notices = [...(smsNotice ? [smsNotice] : []), ...quotaNotices]
    .filter(({ key, level }) => level !== 70 || !dismissed.includes(key))
    .sort((a, b) => b.level - a.level)
    .slice(0, 2)

  return (
    <>
      {paymentIssue && (
        <SystemBanner severity="critical">
          We could not process your payment.{" "}
          {canManage ? (
            <Link className="underline underline-offset-4" href="/dashboard/billing">
              Update billing
            </Link>
          ) : (
            "Ask the workspace owner to update billing."
          )}
        </SystemBanner>
      )}
      {notices.map(({ key, level, text, href, action }) => {
        const severity = level === 100 ? "critical" : level === 90 ? "warning" : "info"

        return (
          <SystemBanner key={key} severity={severity}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>{text}</span>
              <Link href={href} className="font-medium underline underline-offset-4">
                {action}
              </Link>
              {level === 70 && (
                <button
                  type="button"
                  className="ml-auto px-2 underline underline-offset-4"
                  aria-label={`Dismiss ${text}`}
                  onClick={() => setDismissed((current) => [...current, key])}
                >
                  Dismiss
                </button>
              )}
            </div>
          </SystemBanner>
        )
      })}
    </>
  )
}
