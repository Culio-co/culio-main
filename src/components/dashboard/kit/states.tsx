"use client"

import Link from "next/link"
import { Component, type ReactNode } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

export function ListSkeleton({ label, rows = 3, className }: { label: string; rows?: number; className?: string }) {
  return (
    <div role="status" className={cn("grid gap-2", className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} aria-hidden="true" className="grid gap-2 rounded-md border p-3">
          <Skeleton className="h-3 w-2/5" />
          <Skeleton className="h-3 w-3/5" />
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
    <section className={cn("grid content-start gap-3 rounded-lg border bg-card p-4", className)}>
      <div role="alert" className="space-y-1">
        <h2 className="font-semibold">{heading}</h2>
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
      <div className="flex flex-wrap gap-2">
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
