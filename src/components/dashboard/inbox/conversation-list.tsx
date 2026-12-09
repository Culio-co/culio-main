"use client"

import { selectClassName } from "@/components/dashboard/kit"
import Link from "next/link"
import { IconAdjustmentsHorizontal } from "@tabler/icons-react"
import { useSearchParams } from "next/navigation"
import { useDeferredValue, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react"
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual"
import type { FunctionArgs } from "convex/server"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { DashboardQueryBoundary, ListSkeleton, RelativeTime, SearchField, TagChip, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { ChannelGlyph } from "@/components/dashboard/messaging/channel-icon"
import { ProfileAvatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { cn } from "@/lib/utils"
import { SimulateMessage } from "./simulate-message"

const filters = {
  unassigned_open: "Unassigned and open",
  hot_waiting: "Hot leads waiting", sla_breached: "Overdue replies",
  all: "All conversations", unassigned: "Unassigned", mine: "Mine", open: "Open",
  waiting_on_customer: "Waiting on customer", follow_up_due: "Follow-up due",
  converted: "Booked or converted", closed: "Closed", spam: "Spam",
} as const
const leads = {
  new_lead: "New lead", hot: "Hot", warm: "Warm", cold: "Cold",
  customer: "Existing customer", vip: "VIP", at_risk: "At risk",
} as const
const selectClass = cn(selectClassName, "h-8 min-w-0")

export function useInboxTime() {
  const { now } = useWorkspace()
  const [tick, setTick] = useState(now)
  useEffect(() => {
    const timer = window.setInterval(() => setTick(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])
  return Math.max(now, tick)
}

export function inboxUrl(path: string, params: URLSearchParams) {
  const query = new URLSearchParams(params)
  query.delete("contactId")
  return query.size ? `${path}?${query}` : path
}

type ListArgs = FunctionArgs<typeof api.inbox.queries.list>
type Channel = NonNullable<ListArgs["channel"]>
type Filter = NonNullable<ListArgs["filter"]>
type Lead = NonNullable<ListArgs["lead"]>

export function ConversationList({ selected }: { selected?: Id<"conversations"> }) {
  const params = useSearchParams()
  const filterParam = params.get("filter") ?? ""
  const leadParam = params.get("lead") ?? ""
  const channelParam = params.get("channel")
  const filter = Object.hasOwn(filters, filterParam) ? filterParam as Filter : "all"
  const lead = Object.hasOwn(leads, leadParam) ? leadParam as Lead : undefined
  const channel: Channel | undefined = channelParam === "sms" || channelParam === "whatsapp" ? channelParam : undefined
  const branchId = (params.get("branchId") || undefined) as ListArgs["branchId"]
  const search = useDeferredValue(params.get("search") ?? "")
  const filtered = !!(search.trim() || channel || branchId || lead || filter !== "all")

  function setFilter(key: string, value: string) {
    const url = new URL(window.location.href)
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
    window.history.replaceState(null, "", url)
  }

  function clearFilters() {
    const url = new URL(window.location.href)
    for (const key of ["search", "filter", "lead", "channel", "branchId"]) url.searchParams.delete(key)
    window.history.replaceState(null, "", url)
  }

  const filtersActive = filter !== "all" || !!lead || !!branchId
  const [filtersOpen, setFiltersOpen] = useState(filtersActive)
  const channels = [
    { value: "", label: "All" },
    { value: "whatsapp", label: "WhatsApp" },
    { value: "sms", label: "SMS" },
  ] as const
  return (
    <section aria-label="Conversations" className="flex h-full min-w-0 flex-col bg-card">
      <div className="space-y-3 px-4 pt-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-base font-medium tracking-tight">Conversations</h1>
          <div className="flex items-center gap-1">
            {filtered && <Button type="button" variant="ghost" size="xs" onClick={clearFilters}>Clear filters</Button>}
            <Button type="button" variant="outline" size="icon-sm" aria-label="Filters" aria-expanded={filtersOpen}
              aria-controls="inbox-filters" title="Filters" className="relative rounded-lg" onClick={() => setFiltersOpen(open => !open)}>
              <IconAdjustmentsHorizontal className="size-4" aria-hidden />
              {filtersActive && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-primary ring-2 ring-card" />}
              {filtersActive && <span className="sr-only">(active)</span>}
            </Button>
          </div>
        </div>
        <SearchField label="Search conversations" placeholder="Search by name or phone" maxLength={120}
          className="basis-auto sm:max-w-none" value={params.get("search") ?? ""} onChange={event => setFilter("search", event.target.value)} />
        <fieldset className="grid grid-cols-3 gap-0.5 rounded-lg bg-muted p-0.5">
          <legend className="sr-only">Channel filter</legend>
          {channels.map(option => (
            <label key={option.value} className="flex h-7 cursor-pointer items-center justify-center rounded-md text-xs font-medium text-muted-foreground transition-colors hover:text-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-xs has-focus-visible:ring-2 has-focus-visible:ring-primary/40 dark:has-checked:bg-input/50">
              <input type="radio" name="inbox-channel" value={option.value} className="sr-only"
                checked={(channel ?? "") === option.value} onChange={() => setFilter("channel", option.value)} />
              {option.label}
            </label>
          ))}
        </fieldset>
        {filtersOpen && (
          <div id="inbox-filters" className="grid grid-cols-2 gap-2">
            <select aria-label="Conversation filter" className={cn(selectClass, "col-span-2")} value={filter} onChange={event => setFilter("filter", event.target.value === "all" ? "" : event.target.value)}>
              {Object.entries(filters).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
            <select aria-label="Lead filter" className={cn(selectClass, "col-span-2")} value={lead ?? ""} onChange={event => setFilter("lead", event.target.value)}>
              <option value="">All leads</option>
              {Object.entries(leads).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
            {branchId && <Button className="col-span-2 w-fit" size="xs" variant="outline" onClick={() => setFilter("branchId", "")}>Show all branches</Button>}
          </div>
        )}
      </div>
      <DashboardQueryBoundary key={JSON.stringify([filter, channel, lead, branchId, search])}
        title="Conversations couldn’t load" className="m-3 self-stretch">
        <ConversationResults selected={selected} filters={{ filter, channel, lead, branchId, search }}
          queryString={inboxUrl("", new URLSearchParams(params))} filtered={filtered} />
      </DashboardQueryBoundary>
    </section>
  )
}

type RowFilters = Omit<ListArgs, "businessId" | "paginationOpts">
function ConversationResults({ selected, filters, queryString, filtered }: {
  selected?: Id<"conversations">
  filters: RowFilters
  queryString: string
  filtered: boolean
}) {
  "use no memo" // TanStack Virtual owns the row measurement and range caches.
  const { can } = useWorkspace()
  const now = useInboxTime()
  const { results, status, loadMore } = useWorkspacePaginatedQuery(api.inbox.queries.list, {
    ...filters,
    now: ["follow_up_due", "hot_waiting", "sla_breached"].includes(filters.filter ?? "") ? now : undefined,
  }, 30)
  const channels = useWorkspaceQuery(api.channels.queries.list, {})
  const scroller = useRef<HTMLDivElement>(null)
  const pendingFocus = useRef<Id<"conversations"> | null>(null)
  const [focused, setFocused] = useState<Id<"conversations">>()
  const focusedIndex = focused ? results.findIndex(row => row.conversation._id === focused) : -1
  const windowed = results.length > 60
  // eslint-disable-next-line react-hooks/incompatible-library -- this component opts out of compiler memoization.
  const virtual = useVirtualizer({
    count: results.length,
    enabled: windowed,
    getScrollElement: () => scroller.current,
    getItemKey: index => results[index].conversation._id,
    estimateSize: () => 90,
    overscan: 6,
    rangeExtractor: range => {
      const visible = defaultRangeExtractor(range)
      // Keep a focused link mounted even if the user scrolls it out of view.
      if (focusedIndex >= 0 && !visible.includes(focusedIndex)) visible.push(focusedIndex)
      return visible.sort((a, b) => a - b)
    },
  })
  const windowRows = virtual.getVirtualItems()

  useLayoutEffect(() => {
    const target = pendingFocus.current
    if (!target) return
    const link = scroller.current?.querySelector<HTMLAnchorElement>('[data-conversation-link="' + target + '"]')
    if (link) {
      pendingFocus.current = null
      link.focus({ preventScroll: true })
    }
  }, [windowRows])

  function traverse(event: KeyboardEvent<HTMLAnchorElement>, index: number) {
    if (!windowed || event.key !== "Tab" || event.ctrlKey || event.metaKey || event.altKey) return
    const nextIndex = index + (event.shiftKey ? -1 : 1)
    const target = results[nextIndex]?.conversation._id
    if (!target || scroller.current?.querySelector('[data-conversation-link="' + target + '"]')) return
    event.preventDefault()
    pendingFocus.current = target
    setFocused(target)
    virtual.scrollToIndex(nextIndex, { align: "auto" })
  }

  function renderRow(index: number, start?: number) {
    const { conversation, contact, tags, extraTags, assignee } = results[index]
    const sla = conversation.slaDueAt
    const span = sla && conversation.lastInboundAt ? sla - conversation.lastInboundAt : undefined
    const overdue = !!(sla && conversation.needsReply && now >= sla)
    const dueSoon = !!(sla && span && conversation.needsReply && now >= sla - span / 4)
    return (
      <li key={conversation._id} ref={windowed ? virtual.measureElement : undefined} data-index={index}
        aria-posinset={windowed ? index + 1 : undefined} aria-setsize={windowed ? results.length : undefined}
        className={windowed ? "absolute inset-x-0 top-0 px-2 pb-0.5" : "px-2 pb-0.5"}
        style={start === undefined ? undefined : { transform: "translateY(" + start + "px)" }}>
        <Link href={deepLinks.conversation(conversation._id) + queryString} prefetch={false}
          data-conversation-link={conversation._id} aria-current={conversation._id === selected ? "page" : undefined}
          onFocus={() => setFocused(conversation._id)} onKeyDown={event => traverse(event, index)}
          className="relative flex gap-3 rounded-xl px-3 py-2.5 transition-colors before:absolute before:inset-y-2.5 before:left-0 before:hidden before:w-0.5 before:rounded-full before:bg-primary hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-[current=page]:bg-muted aria-[current=page]:before:block">
          <ProfileAvatar seed={contact.name} aria-hidden="true" className="size-9" />
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{contact.name}{contact.isSample && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(Sample)</span>}</span>
              <span className="shrink-0 text-[11px] text-muted-foreground"><RelativeTime at={conversation.lastMessageAt} /></span>
            </div>
            <div className="flex items-start gap-2">
              <p className="line-clamp-2 min-w-0 flex-1 text-xs leading-snug text-muted-foreground">
                <ChannelGlyph channel={conversation.lastChannel} className="mr-1 inline size-3 align-[-2px]" />
                {conversation.lastMessagePreview || "New conversation"}
              </p>
              {!!conversation.unreadCount && <span className="mt-0.5 inline-flex h-4.5 min-w-4.5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
                <span className="sr-only">{conversation.unreadCount} unread</span>
                <span aria-hidden="true">{conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}</span>
              </span>}
            </div>
            {(assignee || overdue || dueSoon || tags.length > 0 || extraTags > 0) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-muted-foreground">
                {assignee && <ProfileAvatar seed={assignee.id} title={assignee.name} role="img" aria-label={`Assigned to ${assignee.name}`} className="size-4" />}
                {overdue ? <span className="font-medium text-destructive">SLA overdue</span>
                  : dueSoon && <span className="font-medium text-amber-700 dark:text-amber-400">SLA due soon</span>}
                {tags.map(tag => <TagChip key={tag.id} label={tag.name} />)}
                {extraTags > 0 && <span>+{extraTags}</span>}
              </div>
            )}
          </div>
        </Link>
      </li>
    )
  }

  return (
    <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      {status === "LoadingFirstPage" && <ListSkeleton label="Loading conversations…" rows={5} className="p-3" />}
      {status !== "LoadingFirstPage" && !results.length && (
        <div className="space-y-3 px-4 py-6 text-sm text-muted-foreground">
          <p role="status">{status !== "Exhausted"
            ? "No matching conversations on this page. Load more to keep looking."
            : filtered ? "No matching conversations." : "No conversations yet. Connect WhatsApp or create a QR code to start receiving enquiries."}</p>
          {!filtered && status === "Exhausted" && (
            <ul className="space-y-2 font-medium text-primary underline-offset-4 [&_a:hover]:underline">
              {can("channels.manage") && <><li><Link href={deepLinks.whatsapp}>Connect WhatsApp</Link></li>
                <li><Link href={deepLinks.qr}>Generate QR code</Link></li></>}
              {can("campaigns.manage") && <li><Link href={deepLinks.campaign({ goal: "enquiry_follow_up" })}>Launch enquiry campaign</Link></li>}
              {can("contacts.view") && <li><Link href="/dashboard/contacts">View contacts</Link></li>}
            </ul>
          )}
        </div>
      )}
      {!!results.length && <ul aria-label="Loaded conversations" className="relative" data-windowed={windowed || undefined}
        style={windowed ? { height: virtual.getTotalSize() } : undefined}>
        {windowed ? windowRows.map(row => renderRow(row.index, row.start)) : results.map((_, index) => renderRow(index))}
      </ul>}
      {(status === "CanLoadMore" || status === "LoadingMore") && (
        <Button className="mx-4 my-2" size="sm" variant="outline" loading={status === "LoadingMore"} focusableWhenDisabled
          onClick={() => { if (status === "CanLoadMore") loadMore(30) }}>
          Load more
        </Button>
      )}
      {!selected && <div className="border-t border-edge px-4 py-3"><SimulateMessage channels={channels} /></div>}
    </div>
  )
}
