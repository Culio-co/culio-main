"use client"

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import {
  useConvexAuth,
  useQuery,
  usePaginatedQuery,
  type OptionalRestArgsOrSkip,
  type PaginatedQueryReference,
  type PaginatedQueryArgs,
} from "convex/react"
import type { FunctionArgs, FunctionReference } from "convex/server"
import { ConvexError } from "convex/values"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import type { Doc, Id } from "../../../../convex/_generated/dataModel"
import { can, type Permission } from "../../../../convex/core/permissions"
import type { UsageView } from "../../../../convex/core/usage"

type Workspace = {
  business: Doc<"businesses">
  member: Doc<"businessMembers">
  usage: UsageView
  entitlements: {
    plan: string
    status: string
    features: Record<string, boolean>
    limits: Record<string, number | null>
    trialEndsAt?: number
  }
}
type UpgradeReason = { message: string; recommendedPlan?: string }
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
export function UpgradeModal({ reason, onClose }: { reason: UpgradeReason | null; onClose: () => void }) {
  const workspace = useContext(Context)
  return (
    <Dialog
      open={!!reason}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent>
        <DialogTitle>Upgrade your plan</DialogTitle>
        <DialogDescription>{reason?.message}</DialogDescription>
        {workspace && can(workspace.member.role, "billing.view") ? (
          <Link
            onClick={onClose}
            className="underline"
            href={`/dashboard/billing/plans?highlight=${encodeURIComponent(reason?.recommendedPlan ?? "growth")}`}
          >
            Compare plans
          </Link>
        ) : (
          <p>Contact your workspace owner to review plan options.</p>
        )}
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
    <Button variant="outline" onClick={() => upgrade({ message: `${label} requires a different plan.` })}>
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
export async function runAction<T>(action: () => Promise<T>, openUpgrade: Upgrade): Promise<T | undefined> {
  try {
    return await action()
  } catch (error) {
    const data = error instanceof ConvexError ? error.data : null
    const message = typeof data === "string" ? data : (data?.message ?? "Something went wrong. Please try again.")
    toast.error(message)
    if (data?.code === "PLAN_LIMIT") openUpgrade({ message, recommendedPlan: data.recommendedPlan })
  }
}
export function useRunAction() {
  const open = useUpgradeGate()
  return useCallback(<T,>(action: () => Promise<T>) => runAction(action, open), [open])
}
