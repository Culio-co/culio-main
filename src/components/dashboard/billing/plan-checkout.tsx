"use client"

import { useAction } from "convex/react"
import { useState } from "react"
import type { FunctionReturnType } from "convex/server"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { Button } from "@/components/ui/button"

export type Pricing = FunctionReturnType<typeof api.plans.queries.catalog>
export type Offer = Pricing["plans"][number]
export type Frequency = "monthly" | "annual"

export const planNames = { trial: "Free Trial", starter: "Starter", growth: "Growth", pro: "Pro", business: "Business" } as const
export const planBenefits = {
  trial: "Explore Culio with demo messaging.",
  starter: "Run campaigns and manage your inbox with a small team.",
  growth: "Automate follow-ups and measure customer activity.",
  pro: "Add branches and unlock advanced analytics and integrations.",
  business: "Support a larger team with flexible limits.",
} as const

export function priceLabel(amount: number, currency: string) {
  return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(amount)
}

export function PlanCheckoutButton({ businessId, plan, frequency, portal, children, className, variant }: {
  businessId: Id<"businesses">; plan: Offer["key"]; frequency: Frequency; portal?: boolean; children: string
  className?: string; variant?: "default" | "outline"
}) {
  const checkout = useAction(api.bachs.createCheckout)
  const manage = useAction(api.bachs.openPortal)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState("")
  return <div className="space-y-1">
    <Button className={className} variant={variant} loading={pending} onClick={async () => {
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
