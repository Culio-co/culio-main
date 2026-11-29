"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useId, useRef, useState, type Ref } from "react"
import { useMutation } from "convex/react"
import { IconCircleDashedPlus, IconGripVertical, IconLeaf, IconSelector } from "@tabler/icons-react"
import { Reorder, useDragControls, useReducedMotion } from "motion/react"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { ROLE_LABELS } from "../../../../convex/core/permissions"
import { buttonVariants } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"
import { planNames } from "../billing/plan-checkout"
import {
  useRunAction,
  useUpgradeGate,
  useWorkspace,
  useWorkspaceQueryOutcome,
} from "../kit/workspace"
import { railRow, railText } from "./sidebar-navigation"

export type BusinessSummary = {
  _id: Id<"businesses">
  name: string
}

const rowClass = [
  "flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-full px-1.5 text-left text-sm",
  "outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
].join(" ")
const circleClass = "grid size-8 shrink-0 place-items-center rounded-full"
const formatCount = (count: number) => count.toLocaleString("en")

export function SidebarWorkspaceSwitcher({
  businesses,
  billingNoticesAvailable,
  collapsed = false,
  sidebarBoundary,
  onAdd,
  onNavigate,
}: {
  businesses: BusinessSummary[]
  billingNoticesAvailable?: boolean
  collapsed?: boolean
  sidebarBoundary?: HTMLElement | null
  onAdd: () => void
  onNavigate?: () => void
}) {
  const { business, businessId, can, entitlements, member, role, usage } = useWorkspace()
  const router = useRouter()
  const switchBusiness = useMutation(api.workspace.mutations.setActiveBusiness)
  const run = useRunAction()
  const upgrade = useUpgradeGate()
  const [open, setOpen] = useState(false)
  const [order, setOrder] = useState<Id<"businesses">[]>([])
  const [announcement, setAnnouncement] = useState("")
  const pendingOrder = useRef<Id<"businesses">[] | null>(null)
  const activeRow = useRef<HTMLButtonElement | null>(null)
  const hintId = useId()
  const storageKey = `culio.workspace-order:${member.userId}`
  const allowBilling = can("billing.view")
  const allowSettings = can("settings.manage")
  const allowAdd = can("billing.manage")
  const billing = useWorkspaceQueryOutcome(
    api.plans.queries.notices,
    open && allowBilling && billingNoticesAvailable ? {} : "skip",
  )
  const usedSeats = billing instanceof Error ? undefined : billing?.used.seats
  const seatLimit = entitlements.limits.seats
  const plan = planNames[entitlements.plan as keyof typeof planNames] ?? entitlements.plan
  const planLabel = entitlements.plan === "trial" ? plan : `${plan} Plan`
  const seatTotal = typeof seatLimit === "number" ? `/${formatCount(seatLimit)}` : ""
  const memberLabel = seatLimit == null && usedSeats === 1 ? "member" : "members"

  const byId = new Map(businesses.map((item) => [item._id, item]))
  const orderedIds = [...new Set([...order, ...byId.keys()])].filter((id) => byId.has(id))
  const canReorder = orderedIds.length > 1
  const boundary = collapsed ? undefined : (sidebarBoundary ?? undefined)

  function changeOpen(next: boolean) {
    if (next) {
      try {
        const stored = localStorage.getItem(storageKey)
        const saved: unknown = stored ? JSON.parse(stored) : []
        setOrder(
          Array.isArray(saved)
            ? saved.filter((id): id is Id<"businesses"> => typeof id === "string")
            : [],
        )
      } catch {
        // The current order still works when storage is unavailable.
      }
      setAnnouncement("")
    }
    setOpen(next)
  }

  function saveOrder(next: Id<"businesses">[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      // Keep the reordered list usable in the current popover.
    }
  }

  function previewOrder(next: Id<"businesses">[]) {
    pendingOrder.current = next
    setOrder(next)
  }

  function finishReorder() {
    if (pendingOrder.current) saveOrder(pendingOrder.current)
    pendingOrder.current = null
  }

  function moveBusiness(index: number, offset: number) {
    const target = index + offset
    if (target < 0 || target >= orderedIds.length) return
    const next = [...orderedIds]
    const id = next[index]
    next.splice(index, 1)
    next.splice(target, 0, id)
    setOrder(next)
    saveOrder(next)
    setAnnouncement(`${byId.get(id)?.name} moved to position ${target + 1} of ${next.length}.`)
  }

  function close() {
    setOpen(false)
    onNavigate?.()
  }

  function selectBusiness(id: Id<"businesses">) {
    close()
    if (id === businessId) return
    void run(async () => {
      await switchBusiness({ businessId: id })
      router.replace("/dashboard")
      router.refresh()
    })
  }

  function addBusiness() {
    close()
    if (entitlements.limits.businesses === null) {
      onAdd()
      return
    }

    upgrade({
      message: "Your plan has reached its business limit.",
      recommendedPlan: "business",
    })
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger
        aria-label={`Switch workspace, ${business.name}`}
        data-rail-tip={business.name}
        className="block h-11.5 w-full shrink-0 cursor-pointer overflow-hidden rounded-full bg-background text-left
                   ring-1 ring-border ring-inset hover:bg-muted
                   focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
      >
        <span className={cn("flex h-full items-center gap-2.5 p-2", railRow)}>
          <span className="grid h-full w-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
            <IconLeaf className="size-5" aria-hidden="true" />
          </span>
          <span className={cn("flex min-w-0 flex-1 items-center gap-2", railText())}>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.9375rem] leading-tight font-medium">
                {business.name}
              </span>
              {business.city && (
                <span className="block truncate text-[0.8125rem] leading-tight text-muted-foreground">
                  {business.city}
                </span>
              )}
            </span>
            <IconSelector
              className="mr-0.5 size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          </span>
        </span>
      </PopoverTrigger>
      <PopoverContent
        align={boundary ? "center" : "start"}
        side={collapsed ? "right" : "bottom"}
        sideOffset={8}
        collisionBoundary={boundary}
        collisionAvoidance={boundary ? { fallbackAxisSide: "none" } : undefined}
        initialFocus={(method) => (method === "keyboard" ? (activeRow.current ?? true) : false)}
        className={cn(
          "no-scrollbar max-h-[min(32rem,var(--available-height))] max-w-(--available-width) gap-0",
          "overflow-y-auto overscroll-contain rounded-[1.25rem] bg-muted p-1.5 text-sm motion-reduce:animate-none",
          boundary ? "w-(--available-width)" : "w-64",
        )}
      >
        <div className="shrink-0 space-y-0.5 rounded-2xl border bg-popover p-2">
          <PopoverTitle className="px-1.5 pt-0.5 pb-1 text-xs font-normal text-muted-foreground">
            Businesses
          </PopoverTitle>
          {canReorder && (
            <>
              <p id={hintId} className="sr-only">
                Drag to reorder, or use the Up and Down arrow keys on a reorder handle.
              </p>
              <span role="status" className="sr-only">
                {announcement}
              </span>
            </>
          )}
          <Reorder.Group
            axis="y"
            values={orderedIds}
            onReorder={previewOrder}
            aria-label="Businesses"
            className="relative grid gap-0.5"
          >
            {orderedIds.map((id, index) => (
              <BusinessRow
                key={id}
                item={byId.get(id)!}
                active={id === businessId}
                buttonRef={id === businessId ? activeRow : undefined}
                reorderHint={canReorder ? hintId : undefined}
                onSelect={() => selectBusiness(id)}
                onMove={(offset) => moveBusiness(index, offset)}
                onDragEnd={finishReorder}
              />
            ))}
          </Reorder.Group>
          {allowAdd && (
            <button type="button" className={rowClass} onClick={addBusiness}>
              <span className={cn(circleClass, "border bg-popover")}>
                <IconCircleDashedPlus className="size-5" aria-hidden="true" />
              </span>
              Add new business
            </button>
          )}
        </div>
        {(allowBilling || allowSettings) && (
          <div className="shrink-0 space-y-3 px-2.5 py-3">
            {allowBilling && (
              <ContactUsage
                used={usage.contactCount}
                limit={entitlements.limits.contacts}
                onNavigate={close}
              />
            )}
            {allowSettings && (
              <Link
                href="/dashboard/settings/business"
                onClick={close}
                className={buttonVariants({
                  variant: "outline",
                  className: "w-full bg-popover text-muted-foreground",
                })}
              >
                Workspace Settings
              </Link>
            )}
          </div>
        )}
        <div className="shrink-0 space-y-1 border-t px-2.5 py-3 text-xs">
          <p className="font-medium break-words">{member.email}</p>
          {allowBilling && (
            <p className="text-muted-foreground tabular-nums">
              {planLabel}
              {usedSeats !== undefined && (
                <>
                  {" · "}
                  {formatCount(usedSeats)}
                  {seatTotal} {memberLabel}
                </>
              )}
            </p>
          )}
          <span className="mt-1 inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-primary">
            {ROLE_LABELS[role]}
          </span>
        </div>
      </PopoverContent>
    </Popover>
  )
}

function BusinessRow({
  item,
  active,
  buttonRef,
  reorderHint,
  onSelect,
  onMove,
  onDragEnd,
}: {
  item: BusinessSummary
  active: boolean
  buttonRef?: Ref<HTMLButtonElement>
  reorderHint?: string
  onSelect: () => void
  onMove: (offset: number) => void
  onDragEnd: () => void
}) {
  const controls = useDragControls()
  const reducedMotion = useReducedMotion()
  const [dragging, setDragging] = useState(false)

  return (
    <Reorder.Item
      value={item._id}
      layout="position"
      dragListener={false}
      dragControls={controls}
      dragMomentum={false}
      transition={reducedMotion ? { duration: 0 } : { type: "spring", duration: 0.25, bounce: 0 }}
      onDragStart={() => setDragging(true)}
      onDragEnd={() => {
        setDragging(false)
        onDragEnd()
      }}
      className={cn("group/business relative rounded-full", dragging && "bg-muted shadow-sm")}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-current={active ? "true" : undefined}
        onClick={onSelect}
        className={cn(
          rowClass,
          reorderHint && "group-focus-within/business:bg-muted [@media(hover:none)]:pr-10",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            circleClass,
            active
              ? "bg-muted text-foreground"
              : "border bg-muted/40 font-medium text-muted-foreground",
            reorderHint &&
              "[@media(hover:hover)]:group-hover/business:opacity-0 [@media(hover:hover)]:group-focus-within/business:opacity-0",
            dragging && "opacity-0",
          )}
        >
          {active ? <IconLeaf className="size-5" /> : item.name.trim().charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 truncate">{item.name}</span>
      </button>
      {reorderHint && (
        <button
          type="button"
          aria-label={`Reorder ${item.name}`}
          aria-describedby={reorderHint}
          onPointerDown={(event) => {
            if (event.button !== 0) return
            event.preventDefault()
            event.currentTarget.focus({ preventScroll: true })
            controls.start(event)
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return
            event.preventDefault()
            onMove(event.key === "ArrowUp" ? -1 : 1)
          }}
          className={cn(
            circleClass,
            "pointer-events-none absolute inset-y-0 left-1.5 my-auto touch-none cursor-grab text-muted-foreground opacity-0",
            "outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            "group-hover/business:pointer-events-auto group-hover/business:opacity-100",
            "group-focus-within/business:pointer-events-auto group-focus-within/business:opacity-100",
            "[@media(hover:none)]:pointer-events-auto [@media(hover:none)]:right-1.5",
            "[@media(hover:none)]:left-auto [@media(hover:none)]:opacity-100",
            dragging && "pointer-events-auto opacity-100",
          )}
        >
          <IconGripVertical aria-hidden="true" className="size-4.5" />
        </button>
      )}
    </Reorder.Item>
  )
}

function ContactUsage({
  used,
  limit,
  onNavigate,
}: {
  used: number
  limit: number | null | undefined
  onNavigate: () => void
}) {
  let detail = `${formatCount(used)} contacts`
  if (typeof limit === "number") {
    detail = `${formatCount(Math.max(0, limit - used))} left`
  } else if (limit === null) {
    detail = "Unlimited contacts"
  }

  return (
    <div className="space-y-1.5">
      <Link
        href="/dashboard/billing"
        onClick={onNavigate}
        aria-label={`Usage and plan, ${detail}`}
        className="flex items-baseline justify-between gap-2 rounded-sm text-xs outline-none hover:underline
                   focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="font-medium">Usage</span>
        <span className="text-muted-foreground tabular-nums">{detail}</span>
      </Link>
      {typeof limit === "number" && limit > 0 && (
        <Progress
          value={Math.min(used, limit)}
          max={limit}
          aria-label="Contact usage"
          getAriaValueText={() => `${formatCount(used)} of ${formatCount(limit)} contacts used`}
          className="w-full **:data-[slot=progress-track]:h-2 **:data-[slot=progress-track]:overflow-hidden
                     **:data-[slot=progress-track]:rounded-full **:data-[slot=progress-track]:bg-foreground/10
                     **:data-[slot=progress-indicator]:rounded-full **:data-[slot=progress-indicator]:transition-none
                     **:data-[slot=progress-indicator]:motion-safe:animate-in **:data-[slot=progress-indicator]:motion-safe:slide-in-from-left-full
                     **:data-[slot=progress-indicator]:motion-safe:duration-250 **:data-[slot=progress-indicator]:motion-safe:ease-out
                     **:data-[slot=progress-indicator]:bg-[linear-gradient(to_right,var(--primary)_42%,var(--muted)_42%_43%,color-mix(in_oklab,var(--primary)_60%,var(--muted))_43%_84%,var(--muted)_84%_85%,color-mix(in_oklab,var(--primary)_42%,var(--muted))_85%)]"
        />
      )}
    </div>
  )
}
