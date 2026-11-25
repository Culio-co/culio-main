"use client"

import Link from "next/link"
import { useWorkspace } from "../kit/workspace"
import { PageBody, PageHeader } from "../kit/presentation"
import {
  ManageBillingButton,
  LocalBillingSwitch,
  useBillingSummary,
} from "@/components/onboarding/billing-controls"
import type { BillingSummary } from "../../../../convex/lib/billing"

function OwnerBilling({ initial }: { initial: BillingSummary }) {
  const [billing, setBilling] = useBillingSummary(initial)
  return (
    <div className="grid justify-items-start gap-3">
      {billing.canManageBilling && !billing.prepaid ? (
        <ManageBillingButton />
      ) : (
        <Link href="/activate" className="underline">
          {billing.prepaid ? "Renew access" : "Activate workspace"}
        </Link>
      )}
      {process.env.NODE_ENV === "development" && <LocalBillingSwitch billing={billing} onChange={setBilling} />}
    </div>
  )
}
export function BillingOverview({ initial }: { initial: BillingSummary | null }) {
  const { can, entitlements } = useWorkspace()
  return (
    <PageBody>
      <PageHeader title="Billing" />
      <p>Current plan · {entitlements.plan}</p>
      <p>Status · {entitlements.status.replaceAll("_", " ")}</p>
      {initial && can("billing.manage") && <OwnerBilling initial={initial} />}
    </PageBody>
  )
}
