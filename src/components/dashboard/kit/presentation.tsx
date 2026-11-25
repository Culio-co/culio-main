import Link from "next/link"
import type { ReactNode } from "react"
import { IconBrandWhatsapp, IconMessage } from "@tabler/icons-react"
import { formatDistanceToNow } from "date-fns"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

export function PageBody({ children }: { children: ReactNode }) {
  return <div className="mx-auto grid w-full max-w-7xl content-start gap-6 p-4 md:p-8">{children}</div>
}

export function PageHeader({
  title,
  description,
  breadcrumb,
  actions,
}: {
  title: string
  description?: string
  breadcrumb?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header>
      {breadcrumb}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          {description && <p className="mt-2 text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </div>
    </header>
  )
}

export function PageTabs({ tabs, active }: { tabs: { label: string; href: string }[]; active: string }) {
  return (
    <nav aria-label="Sections" className="flex gap-5 overflow-x-auto border-b">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={active === tab.href ? "page" : undefined}
          className="py-2 aria-[current=page]:border-b-2 aria-[current=page]:border-primary"
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  )
}

export function EmptyState({
  title,
  body,
  icon,
  actions,
}: {
  title: string
  body: string
  icon?: ReactNode
  actions?: ReactNode
}) {
  return (
    <section className="rounded-xl border bg-card px-6 py-10 text-center">
      {icon}
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-lg text-muted-foreground">{body}</p>
      {actions && <div className="mt-5 flex flex-wrap justify-center gap-3">{actions}</div>}
    </section>
  )
}

export function StatCard({
  label,
  value,
  comparison,
  split,
}: {
  label: string
  value: ReactNode
  comparison?: string
  split?: ReactNode
}) {
  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="text-sm text-muted-foreground">{label}</h2>
      <p className="my-2 text-3xl font-semibold tabular-nums">{value}</p>
      {comparison && <p>{comparison}</p>}
      {split}
    </section>
  )
}
export function InsightHint({ children }: { children: ReactNode }) {
  return (
    <details className="text-sm text-muted-foreground">
      <summary className="cursor-pointer">What this means</summary>
      {children}
    </details>
  )
}
export function ChartCard({
  title,
  children,
  insight,
}: {
  title: string
  children: ReactNode
  insight?: ReactNode
}) {
  return (
    <section className="grid gap-4 rounded-xl border bg-card p-5">
      <h2 className="font-semibold">{title}</h2>
      {children}
      {insight && <InsightHint>{insight}</InsightHint>}
    </section>
  )
}

const labels: Record<string, string> = {
  service_only: "Service only",
  do_not_message: "Do not message",
  granted: "Consent granted",
  unknown: "Unknown",
  vip: "VIP",
  at_risk: "At risk",
  new_lead: "New lead",
  waiting_on_customer: "Waiting on customer",
}
export function StatusBadge({ status }: { status: string }) {
  const destructive = ["failed", "do_not_message", "disconnected"].includes(status)
  return (
    <Badge variant={destructive ? "destructive" : "secondary"}>
      {labels[status] ?? status.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase())}
    </Badge>
  )
}
export const ConsentBadge = StatusBadge
export const LifecycleBadge = StatusBadge
export function ChannelIcon({ channel }: { channel: "whatsapp" | "sms" }) {
  const Icon = channel === "whatsapp" ? IconBrandWhatsapp : IconMessage
  return (
    <span className="inline-flex items-center gap-1">
      <Icon size={16} aria-hidden />
      {channel === "sms" ? "SMS" : "WhatsApp"}
    </span>
  )
}
export function TagChip({ label }: { label: string }) {
  return <Badge variant="outline">{label}</Badge>
}
export function RelativeTime({ at }: { at: number }) {
  return (
    <time dateTime={new Date(at).toISOString()} title={new Date(at).toISOString()} suppressHydrationWarning>
      {formatDistanceToNow(at, { addSuffix: true })}
    </time>
  )
}
export function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-label={name}
      className="inline-grid size-8 place-items-center rounded-full bg-muted text-xs font-medium"
    >
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word.charAt(0))
        .join("")
        .toUpperCase()}
    </span>
  )
}
export function Money({ minor, currency }: { minor: number; currency: string }) {
  const formatter = new Intl.NumberFormat("en", { style: "currency", currency })
  return <>{formatter.format(minor / 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2))}</>
}
export function SystemBanner({
  children,
  severity = "info",
}: {
  children: ReactNode
  severity?: "info" | "warning" | "critical"
}) {
  return (
    <div
      role="status"
      className={cn(
        "border-l-2 bg-muted px-4 py-2 text-sm",
        severity === "critical" ? "border-destructive bg-destructive/10" : severity === "warning" ? "border-primary bg-primary/10" : "border-primary",
      )}
    >
      {children}
    </div>
  )
}
export function UsageBanner({ used, max, label }: { used: number; max: number | null; label: string }) {
  if (max === null || max <= 0 || used < max * 0.7) return null
  const percent = Math.floor((100 * used) / max)
  return (
    <SystemBanner severity={percent >= 100 ? "critical" : percent >= 90 ? "warning" : "info"}>
      {label} usage is at {percent}% ({used} of {max}).
    </SystemBanner>
  )
}
