import { ProfileAvatar } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"
import { IconAlertTriangle, IconBrandWhatsapp, IconChevronLeft, IconInfoCircle, IconMessage, IconSparkles, IconTag } from "@tabler/icons-react"
import { formatDistanceToNow } from "date-fns"
import Link from "next/link"
import type { ReactNode } from "react"
import { CardTitleHelp } from "./card-title-help"
import { TabIndicator } from "./tab-indicator"

/** The page canvas: a soft grey field that white cards and tables sit on. */
export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn(
      "grid min-h-full w-full min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-5 bg-sidebar px-4 pt-4 pb-8 md:px-6 md:pt-6",
      // An empty DataTable fills the height left in the panel; a flex column lets it take the remaining space,
      // and the bottom padding matches the gap above it so the card sits evenly.
      "has-[>[data-table-fill]]:flex has-[>[data-table-fill]]:flex-col has-[>[data-table-fill]]:pb-5",
      className,
    )}>
      {children}
    </div>
  )
}

/** The page title strip. As the first child of PageBody it runs edge to edge with a hairline under it. */
export function PageHeader({
  title,
  description,
  breadcrumb,
  actions,
}: {
  title: ReactNode
  description?: ReactNode
  breadcrumb?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="@container -mx-4 border-b border-sidebar-border px-4 py-3.5 first:-mt-4 md:-mx-6 md:px-6 md:first:-mt-6">
      {breadcrumb && <div className="mb-1.5 text-sm text-muted-foreground">{breadcrumb}</div>}
      <div className="flex flex-col items-start justify-between gap-3 @min-[32rem]:flex-row @min-[32rem]:items-center">
        <div className="min-w-0 wrap-anywhere">
          <h1 className="text-xl leading-tight font-medium tracking-tight">{title}</h1>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}

/** A back link for detail pages, shown above the title. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 rounded-md text-sm text-muted-foreground hover:text-foreground">
      <IconChevronLeft aria-hidden className="size-4" />
      {children}
    </Link>
  )
}

/**
 * A tab in a `tabListClassName` row. The active pill and underline are drawn by
 * `TabIndicator` so they slide between tabs; the tab itself only turns orange.
 * Inactive tabs show a faint pill on hover (a `before:` layer, so links and
 * buttons both work).
 */
export const tabClassName = cn(
  "relative isolate inline-flex h-11 shrink-0 items-center gap-1.5 px-4 pb-3 text-sm text-foreground transition-colors duration-300",
  "before:absolute before:inset-x-0 before:top-0 before:-z-10 before:h-8 before:rounded-lg before:transition-colors",
  "hover:not-aria-selected:not-aria-[current=page]:before:bg-foreground/5",
  "aria-[current=page]:text-primary aria-selected:text-primary",
)
// The divider is an inset shadow, not a border, so the active underline can cover it inside the scroll box.
// Like PageHeader, the row bleeds through PageBody's padding so the divider runs edge to edge.
// Start the row with <TabIndicator /> to draw the sliding pill and underline.
export const tabListClassName = "relative -mx-4 flex min-w-0 gap-3 overflow-x-auto px-4 md:-mx-6 md:px-6 shadow-[inset_0_-1px_0_var(--color-sidebar-border)] [scrollbar-width:none]"

export function PageTabs({ tabs, active }: { tabs: { label: ReactNode; href: string; count?: number }[]; active: string }) {
  return (
    <nav aria-label="Sections" className={tabListClassName}>
      <TabIndicator />
      {tabs.map((tab) => (
        <Link key={tab.href} href={tab.href} aria-current={active === tab.href ? "page" : undefined} className={tabClassName}>
          {tab.label}
          {tab.count !== undefined && <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums">{tab.count.toLocaleString()}</span>}
        </Link>
      ))}
    </nav>
  )
}

/** A raised white card. Use `Panel` when the card has a heading. */
export const cardClassName = "min-w-0 rounded-xl border border-edge bg-card"

/** A titled card: heading strip on the soft frame, content on white, matching the home charts. */
export function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
  id,
}: {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
  id?: string
}) {
  return (
    <section id={id} className={cn("flex min-w-0 flex-col gap-1.5 rounded-[1.125rem] border bg-muted/65 p-1.5", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-2 pt-1">
          <div className="min-w-0">
            {title && <h2 className="text-base leading-tight font-medium tracking-tight">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cn("grid min-w-0 flex-1 content-start gap-4 rounded-xl border border-edge bg-card p-4 sm:p-5", bodyClassName)}>{children}</div>
    </section>
  )
}

export function EmptyState({
  title,
  body,
  icon,
  actions,
  className,
  children,
}: {
  title: string
  body: ReactNode
  icon?: ReactNode
  actions?: ReactNode
  className?: string
  children?: ReactNode
}) {
  return (
    <section className={cn("grid justify-items-center rounded-2xl border border-edge bg-card px-6 py-12 text-center", className)}>
      <div aria-hidden className="mb-4 grid size-14 place-items-center rounded-2xl bg-primary/8 text-primary ring-1 ring-primary/10 [&>svg]:m-0! [&>svg]:size-6! [&>svg]:text-primary!">
        {icon ?? <IconSparkles />}
      </div>
      <h2 className="text-base font-semibold tracking-tight">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-balance text-muted-foreground">{body}</p>
      {actions && <div className="mt-5 flex flex-wrap justify-center gap-2">{actions}</div>}
      {children && <div className="mt-6 w-full max-w-xl border-t border-dashed pt-6">{children}</div>}
    </section>
  )
}

const statTints = {
  orange: "bg-orange-500",
  indigo: "bg-indigo-500",
  sky: "bg-sky-500",
  green: "bg-green-600",
  red: "bg-red-500",
  slate: "bg-slate-500",
} as const
export type StatTint = keyof typeof statTints

/** A metric tile in the home-card style: label on the soft frame, figure on white. */
export function StatCard({
  label,
  value,
  comparison,
  split,
  icon,
  tint = "orange",
  description,
}: {
  label: string
  value: ReactNode
  comparison?: ReactNode
  split?: ReactNode
  icon?: ReactNode
  tint?: StatTint
  description?: string
}) {
  return (
    <section className="flex min-w-0 flex-col gap-1.5 rounded-[1.125rem] border bg-muted/65 p-1.5 wrap-anywhere">
      <div className="flex min-w-0 items-center gap-2 px-1.5 pt-1">
        <span aria-hidden className={cn("grid size-5 shrink-0 place-items-center rounded-md text-white [&>svg]:size-3.5", statTints[tint])}>
          {icon ?? <span className="size-1.5 rounded-full bg-white/90" />}
        </span>
        <h2 className="min-w-0 text-sm leading-tight font-medium tracking-tight">
          {description ? <CardTitleHelp description={description}>{label}</CardTitleHelp> : label}
        </h2>
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-end rounded-xl border border-edge bg-card px-4 py-3.5">
        <p className="text-2xl leading-none font-semibold tracking-tight tabular-nums md:text-[1.75rem]">{value}</p>
        {comparison && <p className="mt-2 text-sm text-muted-foreground">{comparison}</p>}
        {split && <div className="mt-1 text-xs text-muted-foreground">{split}</div>}
      </div>
    </section>
  )
}

/** Four metric tiles in a row on wide screens. */
export function StatGrid({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <section aria-label={label} className="@container min-w-0">
      <div className="grid gap-3 @min-[28rem]:grid-cols-2 @min-[56rem]:grid-cols-4">{children}</div>
    </section>
  )
}

export function InsightHint({ children }: { children: ReactNode }) {
  return (
    <details className="group text-sm text-muted-foreground">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-md hover:text-foreground [&::-webkit-details-marker]:hidden">
        <IconInfoCircle aria-hidden className="size-4" />
        What this means
      </summary>
      <div className="mt-2 rounded-lg bg-muted/60 px-3 py-2">{children}</div>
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
const tones = {
  green: "bg-green-50 text-green-700 ring-green-600/15 dark:bg-green-500/10 dark:text-green-400 dark:ring-green-400/20",
  red: "bg-red-50 text-red-700 ring-red-600/15 dark:bg-red-500/10 dark:text-red-400 dark:ring-red-400/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20",
  orange: "bg-primary/8 text-primary ring-primary/20",
  blue: "bg-sky-50 text-sky-700 ring-sky-600/15 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/20",
  gray: "bg-muted text-muted-foreground ring-border",
} as const
export type PillTone = keyof typeof tones

/** A small soft-coloured label for states, roles and counts. */
export function Pill({ tone = "gray", children, className, icon }: { tone?: PillTone; children: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <span className={cn("inline-flex h-5.5 w-fit shrink-0 items-center gap-1 rounded-md px-1.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset [&>svg]:size-3", tones[tone], className)}>
      {icon}
      {children}
    </span>
  )
}

const statusTones: Record<string, PillTone> = {
  granted: "green", active: "green", live: "green", connected: "green", available: "green", approved: "green",
  sent: "green", delivered: "green", read: "green", replied: "green", completed: "green", complete: "green",
  published: "green", succeeded: "green", success: "green", paid: "green", converted: "green", booked: "green",
  customer: "gray", vip: "orange", new_lead: "blue", lead: "blue",
  failed: "red", do_not_message: "red", disconnected: "red", opted_out: "red", rejected: "red", unavailable: "red",
  revoked: "red", error: "red", expired: "red", bounced: "red", suspended: "red", overdue: "red",
  pending: "amber", sending: "amber", scheduled: "blue", running: "amber", queued: "amber", waiting: "amber",
  waiting_on_customer: "amber", at_risk: "amber", paused: "amber", submitted: "amber", processing: "amber",
  in_review: "amber", needs_attention: "amber", invited: "amber", trialing: "blue",
  service_only: "gray", unknown: "gray", draft: "gray", archived: "gray", cancelled: "gray", canceled: "gray",
}

export function StatusBadge({ status }: { status: string }) {
  const key = status.toLowerCase().replaceAll(" ", "_")
  return (
    <Pill tone={statusTones[key] ?? "gray"}>
      {labels[status] ?? status.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase())}
    </Pill>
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
  return <Pill tone="orange" icon={<IconTag aria-hidden />}>{label}</Pill>
}
/** "1m ago", "40m ago", "3h ago": for tight rows such as the inbox list. Older than five weeks shows the date. */
function compactTimeAgo(at: number, now = Date.now()) {
  const minutes = Math.floor((now - at) / 60000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  if (days < 35) return `${Math.floor(days / 7)}w ago`
  const date = new Date(at)
  return date.toLocaleDateString("en", {
    month: "short", day: "numeric", year: date.getFullYear() === new Date(now).getFullYear() ? undefined : "numeric",
  })
}
export function RelativeTime({ at, compact }: { at: number; compact?: boolean }) {
  return (
    <time dateTime={new Date(at).toISOString()} title={new Date(at).toISOString()} suppressHydrationWarning>
      {compact ? compactTimeAgo(at) : formatDistanceToNow(at, { addSuffix: true })}
    </time>
  )
}
/** A generated avatar. Pass `className="size-8"` in table rows. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  return <ProfileAvatar seed={name} role="img" aria-label={name} className={className} />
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
  const Icon = severity === "info" ? IconInfoCircle : IconAlertTriangle
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm mx-4",
        severity === "critical"
          ? "border-destructive/25 bg-destructive/6 text-destructive"
          : severity === "warning"
            ? "border-amber-500/25 bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"
            : "border-primary/20 bg-primary/5 text-foreground",
      )}
    >
      <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", severity === "info" && "text-primary")} />
      <div className="min-w-0 flex-1 [&_a]:font-medium [&_a]:underline [&_a]:underline-offset-4">{children}</div>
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
