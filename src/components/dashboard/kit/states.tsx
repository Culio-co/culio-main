"use client"

import Link from "next/link"
import { Component, type ReactNode } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { IconAlertTriangle } from "@tabler/icons-react"

export function ListSkeleton({ label, rows = 3, className }: { label: string; rows?: number; className?: string }) {
  return (
    <div role="status" className={cn("grid divide-y divide-edge overflow-hidden rounded-xl border border-edge bg-card", className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} aria-hidden="true" className="flex items-center gap-3 px-4 py-3">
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
