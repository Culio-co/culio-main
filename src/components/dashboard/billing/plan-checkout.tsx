"use client"

import { useAction } from "convex/react"
import { useState, type ReactNode } from "react"
import type { FunctionReturnType } from "convex/server"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import type { CoreBillingPeriod } from "../../../../convex/lib/billing"
import { Button } from "@/components/ui/button"

export type Pricing = FunctionReturnType<typeof api.plans.queries.catalog>
export type Offer = Pricing["plans"][number]
/** Five years is offered for Core only; Starter and Pro checkouts are monthly or annual. */
export type Frequency = CoreBillingPeriod

// Growth and Business are sold as Core and Enterprise, matching the pricing and activation pages.
export const planNames = { trial: "Free trial", starter: "Starter", growth: "Core", pro: "Pro", business: "Enterprise" } as const
export const planBenefits = {
  trial: "Try Culio with sample conversations.",
  starter: "Run campaigns and manage your inbox with a small team.",
  growth: "Answer customers and follow up as a team.",
  pro: "Add branches and unlock advanced analytics and integrations.",
  business: "Run customer operations across locations.",
} as const

export function priceLabel(amount: number, currency: string) {
  return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(amount)
}

export function PlanCheckoutButton({ businessId, plan, frequency, portal, children, className, variant }: {
  businessId: Id<"businesses">; plan: Offer["key"]; frequency: Frequency; portal?: boolean; children: ReactNode
  className?: string; variant?: "default" | "outline" | "secondary"
}) {
  const checkout = useAction(api.bachs.createCheckout)
  const manage = useAction(api.bachs.openPortal)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState("")
  return <div className="space-y-1">
    <Button size="md" className={className} variant={variant} loading={pending} loadingText={portal ? "Opening billing…" : "Opening checkout…"} onClick={async () => {
      if (pending) return
      setPending(true)
      setMessage("")
      try {
        const url = portal ? await manage({ businessId }) : (await checkout({
          businessId, frequency, tier: plan === "starter" || plan === "pro" ? plan : undefined,
        })).url
        window.location.assign(url)
      } catch (error) {
        const data = error && typeof error === "object" && "data" in error ? error.data : undefined
        setMessage(typeof data === "string" ? data : "Unable to open billing. Try again.")
        setPending(false)
      }
    }}>{children}</Button>
    {message && <p className="max-w-sm text-xs text-destructive" role="alert">{message}</p>}
  </div>
}
