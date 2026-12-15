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

/**
 * Placeholder rows for a list whose frame is already drawn (often a `divide-y` list). Give `className` the loaded row's
 * padding and layout and `children` its bars, so each placeholder row is as tall as a real one.
 */
export function RowsSkeleton({ label, rows = 3, as: Row = "div", className, children }: {
  label: string
  rows?: number
  as?: "div" | "li"
  className?: string
  /** The row's bars; a function gets the row index, to vary bar widths so the list doesn't look stamped. */
  children: ReactNode | ((index: number) => ReactNode)
}) {
  return Array.from({ length: rows }, (_, index) => (
    <Row key={index} role={index === 0 ? "status" : undefined} className={className}>
      {index === 0 && <span className="sr-only">{label}</span>}
      {typeof children === "function" ? children(index) : children}
    </Row>
  ))
}

/**
 * One line of text that hasn't loaded yet. Give `className` the text size and spacing of the loaded line, so the line box
 * keeps its height, and `bar` the width of the words. Renders spans, so it can sit inside headings, paragraphs and buttons.
 */
export function LineSkeleton({ className, bar }: { className?: string; bar?: string }) {
  return (
    <span aria-hidden className={cn("flex h-lh min-w-0 items-center", className)}>
      <span className={cn("h-[0.7em] w-24 max-w-full animate-pulse rounded-sm bg-muted motion-reduce:animate-none", bar)} />
    </span>
  )
}

/** The box of a form control: an input by default; pass `className="h-9 rounded-lg"` for a select or a textarea's height. */
export function ControlSkeleton({ className }: { className?: string }) {
  return <Skeleton aria-hidden className={cn("h-8 w-full", className)} />
}

/** A labelled field whose value hasn't loaded: the real label over a control-sized bar, laid out like `TextField`. */
export function FieldSkeleton({ label, control, className }: { label: ReactNode; control?: string; className?: string }) {
  return (
    <div className={cn("grid min-w-0 content-start gap-1.5 text-sm font-medium", className)}>
      {label}
      <ControlSkeleton className={control} />
    </div>
  )
}

/** A button that waits on data. Sizes match `Button`: `md` is the default, `sm` for compact rows. */
export function ButtonSkeleton({ size = "md", className }: { size?: "sm" | "md" | "default"; className?: string }) {
  return <Skeleton aria-hidden className={cn("shrink-0 rounded-xl", size === "sm" ? "h-7 w-16 rounded-lg" : size === "md" ? "h-9 w-28" : "h-10 w-32", className)} />
}

/** `StatCard` while its figure loads. Pass the real label when it is known; without one the label is a bar too. */
export function StatCardSkeleton({ label, icon, tint = "bg-muted-foreground/25", comparison = false }: {
  label?: ReactNode
  icon?: ReactNode
  tint?: string
  comparison?: boolean
}) {
  return (
    <section aria-hidden className="flex min-w-0 flex-col gap-1.5 rounded-[1.125rem] border bg-muted/65 p-1.5">
      <div className="flex min-w-0 items-center gap-2 px-1.5 pt-1">
        <span className={cn("grid size-5 shrink-0 place-items-center rounded-md text-white [&>svg]:size-3.5", label ? tint : "animate-pulse bg-muted motion-reduce:animate-none")}>
          {label && (icon ?? <span className="size-1.5 rounded-full bg-white/90" />)}
        </span>
        {label ? <h2 className="min-w-0 text-sm leading-tight font-medium tracking-tight">{label}</h2>
          : <LineSkeleton className="text-sm leading-tight" bar="w-28" />}
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-end rounded-xl border border-edge bg-card px-4 py-3.5">
        <LineSkeleton className="text-2xl leading-none md:text-[1.75rem]" bar="w-14" />
        {comparison && <LineSkeleton className="mt-2 text-sm" bar="w-24" />}
      </div>
    </section>
  )
}

/**
 * For a form drawn before its values load: each control keeps its own size but shows as a pulsing bar, so labels,
 * sections and layout match the loaded form exactly. Put it on the form's container together with `inert`.
 */
export const loadingFormClassName = cn(
  "[&_:is(input,select,textarea,button,[role=checkbox],[role=switch])]:animate-pulse motion-reduce:[&_:is(input,select,textarea,button,[role=checkbox],[role=switch])]:animate-none",
  "[&_:is(input,select,textarea,button,[role=checkbox],[role=switch])]:border-transparent! [&_:is(input,select,textarea,button,[role=checkbox],[role=switch])]:bg-muted! [&_:is(input,select,textarea,button,[role=checkbox],[role=switch])]:bg-none!",
  "[&_:is(input,select,textarea,button,[role=checkbox],[role=switch])]:text-transparent! [&_:is(input,select,textarea,button,[role=checkbox],[role=switch])]:shadow-none! [&_:is(input,select,textarea,button,[role=checkbox],[role=switch])]:ring-0!",
  "[&_:is(input,select,textarea,button,[role=checkbox],[role=switch])]:opacity-100! [&_:is(input,textarea)]:placeholder:text-transparent! [&_:is(button,[role=checkbox],[role=switch])_*]:invisible",
  "[&_input::-webkit-calendar-picker-indicator]:invisible",
)

export type CellSkeletonKind = "text" | "avatar" | "icon" | "lines" | "pill" | "actions" | "number"
const cellWidths = ["w-24", "w-16", "w-20", "w-28", "w-14", "w-20"]

/** What a `DataTable` cell shows while rows load; columns pick the shape with `meta: { skeleton }`. */
export function CellSkeleton({ kind = "text", seed = 0 }: { kind?: CellSkeletonKind; seed?: number }) {
  const width = cellWidths[seed % cellWidths.length]
  switch (kind) {
    case "avatar":
      return (
        <span className="flex min-w-0 items-center gap-2.5">
          <Skeleton className="hidden size-8 shrink-0 rounded-full md:block" />
          <span className="grid min-w-0">
            <LineSkeleton className="font-medium" bar={width} />
            <LineSkeleton className="hidden text-xs md:flex" bar="w-20" />
          </span>
        </span>
      )
    case "icon":
      return (
        <span className="flex min-w-0 items-center gap-2.5">
          <Skeleton className="size-6 shrink-0 rounded-md" />
          <LineSkeleton className="font-medium" bar={width} />
        </span>
      )
    case "lines":
      return (
        <span className="grid min-w-0 gap-0.5">
          <LineSkeleton className="font-medium" bar={seed % 2 ? "w-36" : "w-28"} />
          <LineSkeleton className="text-xs" bar={seed % 3 ? "w-48" : "w-40"} />
        </span>
      )
    case "pill":
      return <Skeleton className="h-5.5 w-16 rounded-md" />
    case "actions":
      return (
        <span className="flex justify-end gap-1">
          <Skeleton className="h-7 w-20 rounded-lg" />
          <Skeleton className="h-7 w-12 rounded-lg" />
        </span>
      )
    case "number":
      return <LineSkeleton className="md:justify-end" bar="w-8" />
    default:
      return <LineSkeleton bar={width} />
  }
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
