"use client"

import Link from "next/link"
import { useState } from "react"
import { api } from "../../../../convex/_generated/api"
import { usageMeterLabels } from "../../../../convex/lib/plans"
import { SystemBanner, UsageBanner, useWorkspace, useWorkspaceQueryOutcome } from "../kit"

export function BillingNotices({ ready }: { ready: boolean }) {
  const { businessId, can } = useWorkspace()
  return ready && can("billing.view") ? <WorkspaceNotices key={businessId} /> : <BaseNotices />
}

function BaseNotices() {
  const { can, usage, entitlements } = useWorkspace()
  return <>
    {entitlements.status === "past_due" && <SystemBanner severity="critical">
      We could not process your payment. {can("billing.manage") ? <Link href="/dashboard/billing" className="underline">Update billing</Link>
        : "Contact your workspace owner to update billing."}
    </SystemBanner>}
    <UsageBanner used={usage.contactCount} max={entitlements.limits.contacts ?? null} label="Contacts" />
  </>
}

function WorkspaceNotices() {
  const { can } = useWorkspace()
  const data = useWorkspaceQueryOutcome(api.plans.queries.notices, {})
  const [dismissed, setDismissed] = useState<string[]>([])
  if (!data || data instanceof Error) return <BaseNotices />
  const { levels, used, limits, paymentIssue, available } = data
  const meterKeys = ["contacts", "seats", "activeAutomations"] as const
  const notices = [
    ...(levels.smsCredits ? [{ key: "smsCredits", level: levels.smsCredits, text: available <= 0
      ? "No SMS credits are available." : "Only " + available.toLocaleString() + " SMS credits are available.",
      href: can("billing.manage") ? "/dashboard/billing?credits=1" : "/dashboard/billing", action: can("billing.manage") ? "Add credits" : "View billing" }] : []),
    ...meterKeys.filter(key => levels[key]).map(key => ({
      key, level: levels[key],
      text: levels[key] === 100 ? usageMeterLabels[key] + " limit reached." :
        usageMeterLabels[key] + " are at " + Math.floor(used[key] / (limits[key] ?? 1) * 100) + "% of the plan limit.",
      href: "/dashboard/billing", action: "View usage",
    })),
  ].filter(item => item.level !== 70 || !dismissed.includes(item.key)).sort((a, b) => b.level - a.level)
  return <>
    {paymentIssue && <SystemBanner severity="critical">
      We could not process your payment. {can("billing.manage")
        ? <Link className="underline underline-offset-4" href="/dashboard/billing">Update billing</Link>
        : "Ask the workspace owner to update billing."}
    </SystemBanner>}
    {notices.slice(0, 2).map(item => <SystemBanner key={item.key} severity={item.level === 100 ? "critical" : item.level === 90 ? "warning" : "info"}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>{item.text}</span><Link href={item.href} className="font-medium underline underline-offset-4">{item.action}</Link>
        {item.level === 70 && <button type="button" className="ml-auto px-2 underline underline-offset-4"
          aria-label={"Dismiss " + item.text} onClick={() => setDismissed(current => [...current, item.key])}>Dismiss</button>}
      </div>
    </SystemBanner>)}
  </>
}
