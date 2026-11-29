import { ProfileAvatar } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { IconBrandWhatsapp, IconMessage } from "@tabler/icons-react"
import { formatDistanceToNow } from "date-fns"
import Link from "next/link"
import type { ReactNode } from "react"
import { CardTitleHelp } from "./card-title-help"

export function PageBody({ children }: { children: ReactNode }) {
  return <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-5 p-4 md:gap-6 md:p-6 lg:p-8">{children}</div>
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
        <div className="min-w-0 wrap-anywhere">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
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
          className="shrink-0 py-2 aria-[current=page]:border-b-2 aria-[current=page]:border-primary"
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
    <section className="min-w-0 rounded-xl border bg-card p-4 [overflow-wrap:anywhere] md:p-5">
      <h2 className="text-sm text-muted-foreground">{label}</h2>
      <p className="my-2 text-2xl font-semibold tabular-nums md:text-3xl">{value}</p>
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
  titleDescription,
  children,
  insight,
}: {
  title: string
  titleDescription?: string
  children: ReactNode
  insight?: ReactNode
}) {
  return (
    <section className="flex min-w-0 flex-col gap-2 rounded-[1.125rem] border bg-muted/65 p-1.5">
      <h2 className="px-2 pt-1.5 text-base font-medium tracking-tight">
        {titleDescription ? <CardTitleHelp description={titleDescription}>{title}</CardTitleHelp> : title}
      </h2>
      <div className="flex min-w-0 flex-1 flex-col gap-4 rounded-xl border border-edge bg-card p-4 sm:p-5">
        {children}
        {insight && <InsightHint>{insight}</InsightHint>}
      </div>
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
      <Icon className="size-4" aria-hidden />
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
  return <ProfileAvatar seed={name} role="img" aria-label={name} />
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
