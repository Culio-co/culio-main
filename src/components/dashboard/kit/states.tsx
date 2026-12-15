"use client"

import Link from "next/link"
import { Component, type ReactNode } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { IconAlertTriangle } from "@tabler/icons-react"

/** Use `bare` when the skeleton already sits inside a card, panel, dialog or popover, so it doesn't draw a second card. */
export function ListSkeleton({ label, rows = 3, bare = false, className }: { label: string; rows?: number; bare?: boolean; className?: string }) {
  return (
    <div role="status" className={cn("grid divide-y divide-edge", !bare && "overflow-hidden rounded-xl border border-edge bg-card", className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} aria-hidden="true" className={cn("flex items-center gap-3 py-3", bare ? "first-of-type:pt-0 last-of-type:pb-0" : "px-4")}>
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="grid flex-1 gap-2">
            <Skeleton className="h-3 w-2/5 rounded-sm" />
            <Skeleton className="h-3 w-3/5 rounded-sm" />
          </div>
        </div>
      ))}
    </div>
  )
}

const cellWidths = ["w-3/5", "w-2/5", "w-1/2", "w-1/3", "w-3/5", "w-2/5"]

/** Loading state for `DataTable`: the header row sits on the muted frame and the rows on an inset card, like the loaded table. */
export function TableSkeleton({ label, rows = 12, columns = 5, selectable = false }: { label: string; rows?: number; columns?: number; selectable?: boolean }) {
  const cells = Array.from({ length: Math.min(Math.max(columns, 2), 7) - 1 }, (_, index) => index)
  const checkbox = selectable && <span className="size-4 shrink-0 rounded-[4px] border border-edge bg-card" />
  return (
    <div role="status" className="rounded-2xl border border-edge bg-muted/60 px-1.5 pb-1.5">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="flex h-11 items-center gap-6 px-4">
        {checkbox}
        <div className="flex-[2]"><Skeleton className="h-2.5 w-16 rounded-sm bg-foreground/6" /></div>
        {cells.map(index => (
          <div key={index} className="flex-1 max-md:[&:nth-child(n+4)]:hidden"><Skeleton className="h-2.5 w-14 rounded-sm bg-foreground/6" /></div>
        ))}
      </div>
      <div aria-hidden="true" className="divide-y divide-edge overflow-hidden rounded-xl border border-edge bg-card">
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="flex items-center gap-6 px-4 py-3">
            {checkbox}
            <div className="flex flex-[2] items-center gap-3">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <div className="grid flex-1 gap-2">
                <Skeleton className="h-3 w-3/5 rounded-sm" />
                <Skeleton className="h-2.5 w-2/5 rounded-sm" />
              </div>
            </div>
            {cells.map(index => (
              <div key={index} className="flex-1 max-md:[&:nth-child(n+4)]:hidden">
                <Skeleton className={cn("h-3 rounded-sm", cellWidths[(index + row) % cellWidths.length])} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

type Destination = { href: string; label: string }
type ProblemProps = {
  error: unknown
  retry: () => void
  title?: string
  unavailable?: string
  back?: Destination
  actions?: ReactNode
  className?: string
}

function errorCode(error: unknown) {
  if (!error || typeof error !== "object" || !("data" in error)) return
  const data = error.data
  if (data && typeof data === "object" && "code" in data) return data.code
}

export function DashboardProblem({
  error, retry, title = "This page couldn’t load", unavailable = "This item is unavailable", back, actions, className,
}: ProblemProps) {
  const code = errorCode(error)
  const notFound = code === "NOT_FOUND"
  const denied = code === "FORBIDDEN" || code === "UNAUTHENTICATED"
  const heading = notFound ? unavailable : denied ? "You don’t have access to this" : title
  const message = notFound ? "It may have been removed or may belong to another workspace."
    : denied ? "Ask the workspace owner or an admin for a role with access."
      : "Try loading this again."
  return (
    <section className={cn("grid content-start justify-items-center gap-4 rounded-2xl border border-edge bg-card px-6 py-10 text-center", className)}>
      <div aria-hidden className="grid size-12 place-items-center rounded-2xl bg-destructive/8 text-destructive ring-1 ring-destructive/10">
        <IconAlertTriangle className="size-5" />
      </div>
      <div role="alert" className="space-y-1">
        <h2 className="text-base font-semibold tracking-tight">{heading}</h2>
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {!notFound && !denied && <Button size="sm" type="button" onClick={retry}>Retry</Button>}
        {back && <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={back.href}>{back.label}</Link>}
        {actions}
      </div>
    </section>
  )
}

type BoundaryProps = Omit<ProblemProps, "error" | "retry"> & { children: ReactNode }

export class DashboardQueryBoundary extends Component<BoundaryProps, { failed: boolean; error: unknown }> {
  state: { failed: boolean; error: unknown } = { failed: false, error: null }

  static getDerivedStateFromError(error: unknown) {
    return { failed: true, error }
  }

  render() {
    const { children, ...presentation } = this.props
    if (!this.state.failed) return children
    return <DashboardProblem {...presentation} error={this.state.error}
      retry={() => this.setState({ failed: false, error: null })} />
  }
}
