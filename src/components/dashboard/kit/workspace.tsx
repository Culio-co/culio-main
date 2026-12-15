"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import Link from "next/link"
import {
  useConvexAuth,
  useQuery,
  useQueries,
  usePaginatedQuery,
  type RequestForQueries,
  type OptionalRestArgsOrSkip,
  type PaginatedQueryReference,
  type PaginatedQueryArgs,
} from "convex/react"
import { getFunctionName, makeFunctionReference, type FunctionArgs, type FunctionReference, type FunctionReturnType } from "convex/server"
import { convexToJson, jsonToConvex, ConvexError, type Value } from "convex/values"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import type { Doc, Id } from "../../../../convex/_generated/dataModel"
import { can, type Permission } from "../../../../convex/core/permissions"
import { api } from "../../../../convex/_generated/api"
import { catalog, plans, type Feature } from "../../../../convex/lib/plans"
import type { CoreBillingPeriod } from "../../../../convex/lib/billing"
import { planBenefits, PlanCheckoutButton, planNames, priceLabel } from "../billing/plan-checkout"
import type { UsageView } from "../../../../convex/core/usage"

type Workspace = {
  business: Doc<"businesses">
  member: Doc<"businessMembers">
  usage: UsageView
  pricingAvailable?: boolean
  entitlements: {
    plan: string
    status: string
    features: Record<string, boolean>
    limits: Record<string, number | null>
    trialEndsAt?: number
    billingFrequency?: CoreBillingPeriod
  }
}
type UpgradeReason = { message: string; recommendedPlan?: string; feature?: string; label?: string; limit?: string; max?: number }
type Upgrade = (reason: UpgradeReason) => void
const Context = createContext<(Workspace & { now: number }) | null>(null)
const UpgradeContext = createContext<Upgrade | null>(null)

export function WorkspaceProvider({
  workspace,
  initialTime,
  children,
}: {
  workspace: Workspace
  initialTime: number
  children: ReactNode
}) {
  const [now, setNow] = useState(initialTime)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [])
  const [reason, openUpgrade] = useState<UpgradeReason | null>(null)
  return (
    <Context.Provider value={{ ...workspace, now }}>
      <UpgradeContext.Provider value={openUpgrade}>
        {children}
        <UpgradeModal reason={reason} onClose={() => openUpgrade(null)} />
      </UpgradeContext.Provider>
    </Context.Provider>
  )
}
export function useWorkspace() {
  const workspace = useContext(Context)
  if (!workspace) throw new Error("A workspace is required.")
  const role = workspace.member.role
  return {
    ...workspace,
    role,
    businessId: workspace.business._id,
    can: (permission: Permission) => can(role, permission),
  }
}
export function useUpgradeGate() {
  const open = useContext(UpgradeContext)
  if (!open) throw new Error("A workspace is required.")
  return open
}
const upgradeLabels: Record<string, string> = {
  contacts: "more contacts", seats: "more team seats", activeAutomations: "more automations", branches: "more branches",
  standard_analytics: "standard analytics", advanced_analytics: "advanced analytics", custom_fields: "custom fields",
  live_channels: "live messaging", multi_branch: "multiple branches", integrations: "integrations",
  api_webhooks: "API and webhooks", advanced_automations: "advanced automations", segment_builder: "the segment builder",
}

export function UpgradeModal({ reason, onClose }: { reason: UpgradeReason | null; onClose: () => void }) {
  const workspace = useWorkspace()
  const allowed = workspace.can("billing.view")
  const data = useWorkspaceQuery(api.plans.queries.catalog, reason && allowed && workspace.pricingAvailable ? {} : "skip")
  const feature = reason?.feature as Feature | undefined
  const recommendation = reason?.recommendedPlan ??
    (feature ? plans.find(key => key !== "trial" && catalog(key).features[feature]) : undefined) ?? "growth"
  const recommended = data?.plans.find(plan => plan.key === recommendation)
  const frequency = recommended?.monthly == null && recommended?.annual != null ? "annual" : "monthly"
  const amount = frequency === "annual" ? recommended?.annual : recommended?.monthly
  const canStart = frequency === "annual" ? recommended?.canStartAnnual : recommended?.canStartMonthly
  const unlock = reason?.label ?? upgradeLabels[reason?.feature ?? reason?.limit ?? ""]
  const currentPlan = data?.current ?? workspace.entitlements.plan
  const planLabel = planNames[currentPlan as keyof typeof planNames] ?? currentPlan
  return (
    <Dialog
      open={!!reason}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent>
        <DialogTitle>{unlock ? "Upgrade to unlock " + unlock : "Upgrade your plan"}</DialogTitle>
        <DialogDescription>{reason?.message}</DialogDescription>
        <div className="space-y-2 rounded-lg border bg-muted/40 p-3 text-sm">
          <p className="text-muted-foreground">Current plan <strong className="text-foreground">{planLabel}</strong>
            {typeof reason?.max === "number" && reason.limit && <span> · {reason.max.toLocaleString()} {upgradeLabels[reason.limit]?.replace(/^more /, "") ?? "included"}</span>}
          </p>
          {recommended && data && <>
            <div className="flex flex-wrap justify-between gap-2">
              <strong>{planNames[recommended.key]}</strong>
              <span>{amount == null ? "Talk to us" : priceLabel(amount, data.currency) + (frequency === "annual" ? " / year" : " / month")}</span>
            </div>
            <p className="text-muted-foreground">{planBenefits[recommended.key]}</p>
          </>}
        </div>
        {allowed ? <div className="flex flex-wrap items-center gap-3">
          {recommended && data?.canManage && (canStart || data.portal) &&
            <PlanCheckoutButton businessId={workspace.businessId} plan={recommended.key} frequency={frequency} portal={data.portal}>Upgrade now</PlanCheckoutButton>}
          <Link onClick={onClose} className="text-sm underline underline-offset-4"
            href={`/dashboard/billing/plans?highlight=${encodeURIComponent(recommendation)}`}>
            Compare plans
          </Link>
          {recommended && data?.canManage && !data.portal && amount == null &&
            <a href="mailto:contact@culio.co" className="text-sm underline underline-offset-4">Contact Culio</a>}
          {!workspace.can("billing.manage") && <p className="text-sm text-muted-foreground">Ask the workspace owner to upgrade.</p>}
        </div> : <p className="text-sm">Contact your workspace owner to review plan options.</p>}
      </DialogContent>
    </Dialog>
  )
}
export function PermissionGate({
  permission,
  children,
  fallback = null,
}: {
  permission: Permission
  children: ReactNode
  fallback?: ReactNode
}) {
  return useWorkspace().can(permission) ? children : fallback
}
export function FeatureGate({
  feature,
  children,
  label,
}: {
  feature: string
  children: ReactNode
  label: string
}) {
  const { entitlements } = useWorkspace()
  const upgrade = useUpgradeGate()
  if (entitlements.features[feature]) return children
  return (
    <Button size="md" variant="outline" onClick={() => upgrade({ message: `${label} requires a different plan.`, feature, label: label.toLowerCase() })}>
      {label} · Upgrade
    </Button>
  )
}

type TenantQuery = FunctionReference<"query", "public", { businessId: Id<"businesses"> }>
export function useWorkspaceQuery<Q extends TenantQuery>(
  query: Q,
  args: Omit<FunctionArgs<Q>, "businessId"> | "skip",
) {
  const { businessId } = useWorkspace()
  const { isAuthenticated } = useConvexAuth()
  const scoped = isAuthenticated && args !== "skip" ? ({ ...args, businessId } as FunctionArgs<Q>) : "skip"
  return useQuery(query, ...([scoped] as OptionalRestArgsOrSkip<Q>))
}
/** Optional dashboard chrome can display its own error without taking down the route. */
export function useWorkspaceQueryOutcome<Q extends TenantQuery>(
  query: Q,
  args: Omit<FunctionArgs<Q>, "businessId"> | "skip",
): FunctionReturnType<Q> | Error | undefined {
  const { businessId } = useWorkspace()
  const { isAuthenticated } = useConvexAuth()
  const name = getFunctionName(query)
  const scope = isAuthenticated && args !== "skip" ? JSON.stringify(convexToJson({ ...args, businessId })) : undefined
  const request = useMemo((): RequestForQueries => {
    if (scope === undefined) return {}
    return { result: { query: makeFunctionReference<"query">(name), args: jsonToConvex(JSON.parse(scope)) as Record<string, Value> } }
  }, [name, scope])
  return useQueries(request).result
}

export function useWorkspacePaginatedQuery<Q extends PaginatedQueryReference & TenantQuery>(
  query: Q,
  args: Omit<PaginatedQueryArgs<Q>, "businessId"> | "skip",
  pageSize = 25,
) {
  const { businessId } = useWorkspace()
  const { isAuthenticated } = useConvexAuth()
  return usePaginatedQuery(
    query,
    isAuthenticated && args !== "skip" ? ({ ...args, businessId } as PaginatedQueryArgs<Q>) : "skip",
    { initialNumItems: pageSize },
  )
}
export function upgradeReason(message: string, data: { recommendedPlan?: unknown; feature?: unknown; limit?: unknown; max?: unknown }): UpgradeReason {
  return {
    message, recommendedPlan: typeof data.recommendedPlan === "string" ? data.recommendedPlan : undefined,
    feature: typeof data.feature === "string" ? data.feature : undefined,
    limit: typeof data.limit === "string" ? data.limit : undefined,
    max: typeof data.max === "number" ? data.max : undefined,
  }
}

export async function runAction<T>(action: () => Promise<T>, openUpgrade: Upgrade): Promise<T | undefined> {
  try {
    return await action()
  } catch (error) {
    const data = error instanceof ConvexError ? error.data : null
    const message = typeof data === "string" ? data : (data?.message ?? "Something went wrong. Please try again.")
    toast.error(message)
    if (data?.code === "PLAN_LIMIT") openUpgrade(upgradeReason(message, data))
  }
}
export function useRunAction() {
  const open = useUpgradeGate()
  return useCallback(<T,>(action: () => Promise<T>) => runAction(action, open), [open])
}
