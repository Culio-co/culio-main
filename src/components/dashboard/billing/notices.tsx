"use client"

import { api } from "../../../../convex/_generated/api"
import { usageMeterLabels } from "../../../../convex/lib/plans"
import { useWorkspace, useWorkspaceQueryOutcome } from "../kit"
import { NoticeToast, type Notice } from "../kit/notice-toast"

type Level = 70 | 90 | 100

export function BillingNotices({ ready }: { ready: boolean }) {
  const { businessId, can } = useWorkspace()

  if (ready && can("billing.view")) {
    return <WorkspaceBillingNotices key={businessId} />
  }

  return <BaseNotices />
}

function levelSeverity(level: Level): Notice["severity"] {
  return level === 100 ? "critical" : level === 90 ? "warning" : "info"
}

function paymentNotice(canManage: boolean): Notice {
  return {
    version: "payment",
    severity: "critical",
    message: canManage
      ? "We could not process your payment."
      : "We could not process your payment. Ask the workspace owner to update billing.",
    action: canManage ? { label: "Update billing", href: "/dashboard/billing" } : undefined,
  }
}

function BaseNotices() {
  const { businessId, can, usage, entitlements } = useWorkspace()
  const max = entitlements.limits.contacts ?? null
  const percent = max && max > 0 ? Math.floor((100 * usage.contactCount) / max) : 0
  const level: Level | null = percent >= 100 ? 100 : percent >= 90 ? 90 : percent >= 70 ? 70 : null

  return (
    <>
      <NoticeToast
        slot={`${businessId}:payment`}
        notice={entitlements.status === "past_due" ? paymentNotice(can("billing.manage")) : null}
      />
      <NoticeToast
        slot={`${businessId}:contacts`}
        notice={
          level
            ? {
                version: String(level),
                severity: levelSeverity(level),
                message: `Contacts usage is at ${percent}% (${usage.contactCount} of ${max}).`,
              }
            : null
        }
      />
    </>
  )
}

function WorkspaceBillingNotices() {
  const { businessId, can } = useWorkspace()
  const data = useWorkspaceQueryOutcome(api.plans.queries.notices, {})

  if (!data || data instanceof Error) return <BaseNotices />

  const { levels, used, limits, paymentIssue, available } = data
  const canManage = can("billing.manage")

  // The workspace switcher shows seat usage.
  const meterKeys = ["contacts", "activeAutomations"] as const

  return (
    <>
      <NoticeToast
        slot={`${businessId}:payment`}
        notice={paymentIssue ? paymentNotice(canManage) : null}
      />
      <NoticeToast
        slot={`${businessId}:smsCredits`}
        notice={
          levels.smsCredits
            ? {
                version: String(levels.smsCredits),
                severity: levelSeverity(levels.smsCredits),
                message:
                  available <= 0
                    ? "No SMS credits are available."
                    : `Only ${available.toLocaleString()} SMS credits are available.`,
                action: canManage
                  ? { label: "Add credits", href: "/dashboard/billing?credits=1" }
                  : { label: "View billing", href: "/dashboard/billing" },
              }
            : null
        }
      />
      {meterKeys.map((key) => {
        const level = levels[key]
        const percentUsed = Math.floor((used[key] / (limits[key] ?? 1)) * 100)

        return (
          <NoticeToast
            key={key}
            slot={`${businessId}:${key}`}
            notice={
              level
                ? {
                    version: String(level),
                    severity: levelSeverity(level),
                    message:
                      level === 100
                        ? `${usageMeterLabels[key]} limit reached.`
                        : `${usageMeterLabels[key]} are at ${percentUsed}% of the plan limit.`,
                    action: { label: "View usage", href: "/dashboard/billing" },
                  }
                : null
            }
          />
        )
      })}
    </>
  )
}
