"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useDeferredValue, useEffect, useState } from "react"
import type { FunctionArgs } from "convex/server"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { RelativeTime, TagChip, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { ChannelGlyph } from "@/components/dashboard/messaging/channel-icon"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
const selectClass = "h-8 min-w-0 rounded-md border bg-background px-2 text-sm"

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
  const now = useInboxTime()
  const filterParam = params.get("filter") ?? ""
  const leadParam = params.get("lead") ?? ""
  const channelParam = params.get("channel")
  const filter = Object.hasOwn(filters, filterParam) ? filterParam as Filter : "all"
  const lead = Object.hasOwn(leads, leadParam) ? leadParam as Lead : undefined
  const channel: Channel | undefined = channelParam === "sms" || channelParam === "whatsapp" ? channelParam : undefined
  const branchId = (params.get("branchId") || undefined) as ListArgs["branchId"]
  const search = useDeferredValue(params.get("search") ?? "")
  const { results, status, loadMore } = useWorkspacePaginatedQuery(api.inbox.queries.list, {
    filter, channel, branchId, lead, search,
    now: ["follow_up_due", "hot_waiting", "sla_breached"].includes(filter) ? now : undefined,
  }, 30)
  const channels = useWorkspaceQuery(api.channels.queries.list, {})

  function setFilter(key: string, value: string) {
    const url = new URL(window.location.href)
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
    window.history.replaceState(null, "", url)
  }

  const filtered = !!(search || channel || branchId || lead || filter !== "all")
  return (
    <section aria-label="Conversations" className="flex h-full min-w-0 flex-col">
      <div className="space-y-3 border-b p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-semibold">Inbox</h1>
        </div>
        {branchId && <Button size="xs" variant="outline" onClick={() => setFilter("branchId", "")}>Show all branches</Button>}
        <Input aria-label="Search conversations" placeholder="Search by name or phone" maxLength={120} value={params.get("search") ?? ""} onChange={event => setFilter("search", event.target.value)} />
        <div className="grid grid-cols-2 gap-2">
          <select aria-label="Conversation filter" className={cn(selectClass, "col-span-2")} value={filter} onChange={event => setFilter("filter", event.target.value === "all" ? "" : event.target.value)}>
            {Object.entries(filters).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <select aria-label="Channel filter" className={selectClass} value={channel ?? ""} onChange={event => setFilter("channel", event.target.value)}>
            <option value="">All channels</option><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option>
          </select>
          <select aria-label="Lead filter" className={selectClass} value={lead ?? ""} onChange={event => setFilter("lead", event.target.value)}>
            <option value="">All leads</option>
            {Object.entries(leads).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {results.map(({ conversation, contact, tags, extraTags, assignee }) => {
          const sla = conversation.slaDueAt
          const span = sla && conversation.lastInboundAt ? sla - conversation.lastInboundAt : undefined
          const overdue = !!(sla && conversation.needsReply && now >= sla)
          const dueSoon = !!(sla && span && conversation.needsReply && now >= sla - span / 4)
          return (
            <Link key={conversation._id} href={inboxUrl(deepLinks.conversation(conversation._id), new URLSearchParams(params))}
              aria-current={conversation._id === selected ? "page" : undefined}
              className="block space-y-1 border-b p-3 hover:bg-muted aria-[current=page]:bg-accent">
              <div className="flex items-center gap-2">
                <ChannelGlyph channel={conversation.lastChannel} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{contact.name}{contact.isSample && <span className="ml-2 text-xs text-muted-foreground">(Sample)</span>}</span>
                {!!conversation.unreadCount && <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground" aria-label={`${conversation.unreadCount} unread`}>{conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}</span>}
              </div>
              <p className="truncate text-sm text-muted-foreground">{conversation.lastMessagePreview || "New conversation"}</p>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <RelativeTime at={conversation.lastMessageAt} />
                {assignee && <span aria-label={`Assigned to ${assignee.name}`} title={assignee.name} className="rounded-full bg-muted px-1.5">{assignee.name.split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase()}</span>}
                {overdue ? <span className="font-medium text-destructive">SLA overdue</span>
                  : dueSoon && <span className="font-medium text-amber-700 dark:text-amber-400">SLA due soon</span>}
                {tags.map(tag => <TagChip key={tag.id} label={tag.name} />)}
                {extraTags > 0 && <span>+{extraTags}</span>}
              </div>
            </Link>
          )
        })}
        {status === "LoadingFirstPage" && <p role="status" className="p-4 text-sm">Loading conversations…</p>}
        {status === "Exhausted" && !results.length && (
          <div className="space-y-3 p-4 text-sm text-muted-foreground">
            <p>{filtered ? "No matching conversations." : "No conversations yet. Connect WhatsApp or create a QR code to start receiving enquiries."}</p>
            {!filtered && (
              <ul className="space-y-2 underline underline-offset-4">
                <li><Link href={deepLinks.whatsapp}>Connect WhatsApp</Link></li>
                <li><Link href={deepLinks.qr}>Generate QR code</Link></li>
                <li><Link href={deepLinks.campaign({ goal: "enquiry_follow_up" })}>Launch enquiry campaign</Link></li>
              </ul>
            )}
          </div>
        )}
        {(status === "CanLoadMore" || status === "LoadingMore") && <Button className="m-3" variant="outline" disabled={status === "LoadingMore"} onClick={() => loadMore(30)}>Load more</Button>}
        {!selected && <div className="px-3 py-2"><SimulateMessage channels={channels} /></div>}
      </div>
    </section>
  )
}
