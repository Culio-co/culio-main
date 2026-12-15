"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { IconArrowLeft, IconLayoutSidebarRight, IconMessagePlus, IconMessages } from "@tabler/icons-react"
import { useMutation } from "convex/react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { DashboardQueryBoundary, LineSkeleton, Pill, RelativeTime, StatusBadge, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { ChannelGlyph } from "@/components/dashboard/messaging/channel-icon"
import { MessageBubble } from "@/components/dashboard/messaging/message-bubble"
import { ProfileAvatar } from "@/components/ui/avatar"
import { Button, buttonVariants } from "@/components/ui/button"
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { useSidebar } from "@/components/ui/sidebar"
import { useMediaQuery } from "@/components/dashboard/kit/use-media-query"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { cn } from "@/lib/utils"
import { Composer, type ContactPanel } from "./composer"
import { ConversationList, inboxUrl } from "./conversation-list"
import { SimulateMessage } from "./simulate-message"
import { FailedDeliveries } from "./failed-deliveries"
import { ContextTools, OpenTasks, ThreadActions, WorkflowDialog, type WorkflowAction } from "./workflow"
import type { InboxMember } from "./follow-up-dialog"

const tablet = "(min-width: 768px)"
const desktop = "(min-width: 1024px)"

export function Inbox({ conversationId }: { conversationId?: Id<"conversations"> }) {
  const { businessId, can } = useWorkspace()
  if (!can("inbox.manage")) return <p className="p-6">You don’t have access to the Inbox.</p>
  return <WorkspaceInbox key={businessId} conversationId={conversationId} />
}

function WorkspaceInbox({ conversationId }: { conversationId?: Id<"conversations"> }) {
  const params = useSearchParams()
  const contactId = params.get("contactId") as Id<"contacts"> | null
  const tabletOrLarger = useMediaQuery(tablet)
  const showContextPane = useMediaQuery(desktop)
  // On larger screens the workspace sidebar shows the conversation list, unless it is collapsed to its rail.
  const sidebar = useSidebar()
  const listInSidebar = !sidebar.isMobile && sidebar.open
  const showListPane = tabletOrLarger && !listInSidebar
  const list = <ConversationList selected={conversationId} />
  const mainMinSize = showContextPane && conversationId ? "32rem" : showListPane ? "17.5rem" : "0%"
  const main = conversationId ? (
    <DashboardQueryBoundary key={conversationId} title="Conversation couldn’t load" unavailable="Conversation unavailable"
      back={{ href: inboxUrl("/dashboard/inbox", new URLSearchParams(params)), label: "Back to Inbox" }} className="m-3">
      <Thread conversationId={conversationId} tabletOrLarger={tabletOrLarger} desktopContext={showContextPane} />
    </DashboardQueryBoundary>
  ) : (
    <section className="grid h-full flex-1 place-content-center bg-card p-6 text-center">
      {contactId ? <StartConversation key={contactId} contactId={contactId} /> : (
        <div className="grid justify-items-center gap-3">
          <span aria-hidden className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15 ring-inset">
            <IconMessages className="size-5" />
          </span>
          <p className="max-w-60 text-sm text-muted-foreground">Choose a conversation to see its messages.</p>
        </div>
      )}
    </section>
  )
  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-hidden bg-card">
      <ResizablePanelGroup orientation="horizontal">
        {showListPane && (
          <ResizablePanel id="conversation-list" defaultSize="20rem" minSize="13.4375rem" maxSize="30rem">{list}</ResizablePanel>
        )}
        {showListPane && <ResizableHandle className="bg-edge" />}
        <ResizablePanel id="conversation-main" minSize={mainMinSize}>
          {tabletOrLarger || conversationId || contactId ? main : list}
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  )
}

function StartConversation({ contactId }: { contactId: Id<"contacts"> }) {
  const { businessId } = useWorkspace()
  const router = useRouter()
  const params = useSearchParams()
  const start = useMutation(api.inbox.mutations.startConversation)
  const run = useRunAction()
  const [busy, setBusy] = useState(false)
  return (
    <div className="grid max-w-72 justify-items-center gap-3">
      <span aria-hidden className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15 ring-inset">
        <IconMessagePlus className="size-5" />
      </span>
      <p className="text-sm font-medium">Open a new thread for this contact.</p>
      <Button size="md" loading={busy} loadingText="Starting…" onClick={async () => {
        setBusy(true)
        try {
          const id = await run(() => start({ businessId, contactId }))
          if (id) router.replace(inboxUrl(deepLinks.conversation(id), new URLSearchParams(params)))
        } finally {
          setBusy(false)
        }
      }}>Start conversation</Button>
      <Link className="block text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" href={deepLinks.contact(contactId)}>Back to contact</Link>
      <Link className="block text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline md:hidden" href={inboxUrl("/dashboard/inbox", new URLSearchParams(params))}>Back to Inbox</Link>
    </div>
  )
}

function Thread({ conversationId, tabletOrLarger, desktopContext }: {
  conversationId: Id<"conversations">
  tabletOrLarger: boolean
  desktopContext: boolean
}) {
  const { businessId, business } = useWorkspace()
  const params = useSearchParams()
  const [contextOpen, setContextOpen] = useState(true)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [action, setAction] = useState<WorkflowAction>()
  const members = useWorkspaceQuery(api.inbox.workflow.members, {}) ?? []
  const panel = useWorkspaceQuery(api.inbox.queries.contactPanel, { conversationId })
  const channels = useWorkspaceQuery(api.channels.queries.list, {})
  const { results, status, loadMore } = useWorkspacePaginatedQuery(api.inbox.queries.messages, { conversationId }, 40)
  const markRead = useMutation(api.inbox.mutations.markRead)
  const retry = useMutation(api.messaging.mutations.retry)
  const run = useRunAction()
  const [retrying, setRetrying] = useState<Id<"messages">>()
  const scroller = useRef<HTMLDivElement>(null)
  const messages = results.slice().reverse()
  const failures = results.filter(message => message.status === "failed")
  const canPage = status === "CanLoadMore" || status === "LoadingMore"
  const virtual = useVirtualizer({
    count: messages.length,
    getScrollElement: () => scroller.current,
    getItemKey: index => messages[index]._id,
    estimateSize: () => 92,
    overscan: 8,
    gap: 10,
    paddingStart: 12,
    paddingEnd: 12,
    anchorTo: "end",
    followOnAppend: true,
    scrollEndThreshold: 80,
  })
  const hasMessages = messages.length > 0
  const unread = panel?.conversation.unreadCount
  const newestInbound = results.find(message => message.direction === "inbound")?._id
  const rows = virtual.getVirtualItems()
  const lastInboundInView = !!newestInbound && rows.some(row => messages[row.index]?._id === newestInbound)

  useEffect(() => {
    if (hasMessages) virtual.scrollToEnd()
  }, [virtual, desktopContext, hasMessages])

  useEffect(() => {
    const root = scroller.current
    const target = root?.querySelector("[data-latest-inbound]")
    if (!root || !target || !newestInbound || !unread || !lastInboundInView) return
    let visible = false
    const read = () => {
      if (visible && document.visibilityState === "visible") {
        void markRead({ businessId, conversationId, lastSeenMessageId: newestInbound }).catch(() => {})
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      read()
    }, { root })
    observer.observe(target)
    document.addEventListener("visibilitychange", read)
    return () => {
      observer.disconnect()
      document.removeEventListener("visibilitychange", read)
    }
  }, [businessId, conversationId, desktopContext, lastInboundInView, markRead, newestInbound, unread])

  const contact = panel?.contact
  const name = contact && ([contact.firstName, contact.lastName].filter(Boolean).join(" ") || contact.phone)
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: business.timezone })
  const thread = (
    <section aria-label="Conversation" className="flex h-full min-w-0 flex-col bg-card">
      {/* Header heights match the sidebar's Dashboard/Inbox switch (padding + switch + gap = 4.125rem, plus this 1px border) so the column borders form one line. */}
      <header className="flex min-h-[calc(4.125rem+1px)] shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-edge px-3 py-2.5 md:px-4">
        <Link href={inboxUrl("/dashboard/inbox", new URLSearchParams(params))} aria-label="Back to Inbox"
          className="-mr-1 grid size-9 shrink-0 place-items-center rounded-lg hover:bg-muted md:hidden">
          <IconArrowLeft className="size-4.75" aria-hidden />
        </Link>
        <div className="flex min-w-0 flex-1 basis-[calc(100%-3.5rem)] items-center gap-3 md:basis-full xl:basis-auto">
          {name ? <ProfileAvatar seed={name} aria-hidden="true" className="size-9" /> : <Skeleton aria-hidden="true" className="size-9 shrink-0 rounded-full" />}
          <div className="min-w-0">
            <h2 className="truncate text-sm font-medium">{name ?? <><span className="sr-only">Conversation</span><LineSkeleton bar="w-28" /></>}{contact?.isSample && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(Sample)</span>}</h2>
            {panel && <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <ChannelGlyph channel={panel.conversation.lastChannel} />
              {name !== panel.contact.phone && <span className="tabular-nums">{panel.contact.phone}</span>}<StatusBadge status={panel.conversation.status} />
            </div>}
            {!panel && <Skeleton aria-hidden="true" className="h-5.5 w-32 rounded-md" />}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SimulateMessage channels={channels} conversationId={conversationId} defaultChannel={panel?.conversation.lastChannel} sampleContact={contact?.isSample} />
          {panel && (desktopContext ? (
            <Button variant="outline" size="sm" aria-expanded={contextOpen} onClick={() => setContextOpen(value => !value)}>
              <IconLayoutSidebarRight aria-hidden /> {contextOpen ? "Hide details" : "Contact details"}
            </Button>
          ) : (
            <SheetTrigger render={<Button variant="outline" size="sm" />}><IconLayoutSidebarRight aria-hidden /> Contact details</SheetTrigger>
          ))}
          {panel && <ThreadActions panel={panel} onOpen={setAction} />}
          {!panel && <span aria-hidden="true" className="flex items-center gap-2">
            <Skeleton className="h-7 w-28 rounded-lg" /><Skeleton className="size-7 rounded-lg" />
          </span>}
        </div>
      </header>
      {panel && failures.length > 0 && <FailedDeliveries failures={failures} contactId={panel.contact._id} />}
      {canPage && (
        <div className="flex justify-center border-b border-edge px-3 py-1">
          <Button variant="ghost" size="xs" loading={status === "LoadingMore"} loadingText="Loading…" onClick={() => loadMore(40)}>Load older messages</Button>
        </div>
      )}
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 [overflow-anchor:none] [overflow-wrap:anywhere] md:px-5" aria-label="Messages">
        {status === "LoadingFirstPage" && (
          <div role="status" className="grid gap-3 py-2">
            <span className="sr-only">Loading messages…</span>
            <span aria-hidden="true" className="flex justify-center py-1"><Skeleton className="h-5 w-20 rounded-full" /></span>
            {["w-1/2", "ml-auto w-2/5", "w-3/5", "ml-auto w-1/3"].map(width => (
              <Skeleton key={width} aria-hidden="true" className={cn("h-15 rounded-2xl", width)} />
            ))}
          </div>
        )}
        {status === "Exhausted" && !results.length && <p role="status" className="py-6 text-center text-sm text-muted-foreground">No messages yet. Use the composer to start the conversation.</p>}
        <div className="relative" style={{ height: virtual.getTotalSize() }}>
          {rows.map(row => {
            const index = row.index
            const message = messages[index]
            const day = date.format(message.createdAt)
            const previous = messages[index - 1]
            return (
              <div key={row.key} data-index={row.index} ref={virtual.measureElement}
                data-latest-inbound={message._id === newestInbound ? "" : undefined}
                className="absolute inset-x-0 top-0 space-y-1.5" style={{ transform: `translateY(${row.start}px)` }}>
                {(!previous || date.format(previous.createdAt) !== day) && (
                  <p className="flex justify-center py-2"><span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">{day}</span></p>
                )}
                <MessageBubble message={message} authorName={message.authorName} sourceLabel={message.sourceLabel} demo={message.demo} timeZone={business.timezone}
                  retrying={retrying === message._id} onRetry={async () => {
                    setRetrying(message._id)
                    try {
                      await run(() => retry({ businessId, messageId: message._id }))
                    } finally {
                      setRetrying(undefined)
                    }
                  }} />
                {message.mediaUrl && <div className={message.direction === "outbound" ? "text-right" : undefined}>
                  <a className="text-xs font-medium text-primary underline-offset-4 hover:underline" href={message.mediaUrl} target="_blank" rel="noreferrer">Open {message.media?.fileName ?? "attachment"}</a>
                </div>}
              </div>
            )
          })}
        </div>
      </div>
      {panel ? <div className="max-h-[55%] shrink-0 overflow-y-auto overscroll-contain px-3 pt-1 pb-3 md:max-h-[48%] md:px-4 md:pb-4"><Composer panel={panel} members={members} onWorkflow={setAction} /></div>
        : <ComposerSkeleton />}
    </section>
  )
  return (
    <Sheet open={!desktopContext && sheetOpen} onOpenChange={setSheetOpen}>
      <ResizablePanelGroup orientation="horizontal">
        <ResizablePanel id="thread" minSize={desktopContext ? "17.5rem" : "0%"}>{thread}</ResizablePanel>
        {desktopContext && contextOpen && <ResizableHandle className="bg-edge" />}
        {desktopContext && contextOpen && (
          <ResizablePanel id="contact-context" defaultSize="44%" minSize="14.375rem" maxSize="28.75rem">
            <aside aria-label="Contact context" className="h-full overflow-y-auto overscroll-contain bg-card [overflow-wrap:anywhere]">
              <h2 className="sticky top-0 z-10 flex h-[calc(4.125rem+1px)] items-center border-b border-edge bg-card px-4 text-sm font-medium">Contact details</h2>
              {panel ? <ContextDetails className="p-4" panel={panel} members={members} onOpen={setAction} /> : <ContextDetailsSkeleton />}
            </aside>
          </ResizablePanel>
        )}
      </ResizablePanelGroup>
      {panel && !desktopContext && (
        <SheetContent side={tabletOrLarger ? "bottom" : "right"}
          className="max-h-dvh overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))] [overflow-wrap:anywhere] data-[side=bottom]:max-h-[80dvh] data-[side=bottom]:px-[max(1rem,calc((100vw-40rem)/2))] data-[side=right]:w-[min(90%,24rem)]">
          <SheetTitle className="pr-10 text-base font-medium tracking-tight">Contact details</SheetTitle>
          <ContextDetails panel={panel} members={members} onOpen={value => { setSheetOpen(false); setAction(value) }} />
        </SheetContent>
      )}
      {panel && action && <WorkflowDialog key={action} panel={panel} members={members} action={action} onClose={() => setAction(undefined)} />}
    </Sheet>
  )
}

/** The composer's frame while the conversation loads: mode and channel row, template picker, message box and send row. */
function ComposerSkeleton() {
  return (
    <div aria-hidden="true" className="shrink-0 px-3 pt-1 pb-3 md:px-4 md:pb-4">
      <div className="overflow-hidden rounded-2xl border border-edge bg-card">
        <div className="flex items-center gap-2 px-2.5 pt-2.5"><Skeleton className="h-7 w-36 rounded-lg" /><Skeleton className="ml-auto h-7 w-32 rounded-lg" /></div>
        <div className="px-2.5 pt-2.5"><Skeleton className="h-8 w-full rounded-lg" /></div>
        <div className="h-20 px-3.5 py-3"><LineSkeleton className="text-sm" bar="w-24" /></div>
        <div className="flex items-center justify-between gap-2 px-2.5 pt-1 pb-2.5">
          <Skeleton className="h-7 w-36 rounded-lg" />
          <span className="flex gap-2"><Skeleton className="h-7 w-44 rounded-lg" /><Skeleton className="h-7 w-24 rounded-lg" /></span>
        </div>
      </div>
    </div>
  )
}

/** `ContextDetails` while the contact loads: the summary card, then headed groups of label and value rows. */
function ContextDetailsSkeleton() {
  const rows = (count: number) => (
    <div className="divide-y divide-edge">
      {Array.from({ length: count }, (_, index) => <div key={index} className="flex items-center justify-between gap-3 py-1.5">
        <LineSkeleton bar={index % 2 ? "w-16" : "w-20"} /><LineSkeleton bar={index % 2 ? "w-24" : "w-20"} />
      </div>)}
    </div>
  )
  return (
    <div role="status" className="grid gap-5 p-4 text-sm">
      <span className="sr-only">Loading contact details…</span>
      <section aria-hidden="true" className="overflow-hidden rounded-xl border border-edge bg-card">
        <div className="h-14 bg-linear-to-r from-orange-200 via-primary/70 to-orange-300 dark:from-orange-950 dark:via-primary/50 dark:to-orange-900" />
        <div className="px-3.5 pb-3.5">
          <span className="-mt-7 inline-flex rounded-full bg-card p-1"><Skeleton className="size-12 rounded-full" /></span>
          <LineSkeleton className="mt-1 text-base leading-tight" bar="w-32" />
          <Skeleton className="mt-2 h-5.5 w-32 rounded-md" />
        </div>
      </section>
      {["w-32", "w-20", "w-28"].map((heading, index) => <section key={heading} aria-hidden="true">
        <LineSkeleton className="mb-2 text-sm" bar={heading} />
        {rows(index === 1 ? 2 : 3)}
      </section>)}
    </div>
  )
}

function ContextDetails({ panel, members, onOpen, className }: { panel: ContactPanel; members: InboxMember[]; onOpen: (action: WorkflowAction) => void; className?: string }) {
  const { contact, conversation, campaign, notes, timeline, tasks, activeRun, conversions } = panel
  const name = [contact.firstName, contact.lastName].filter(Boolean).join(" ") || contact.phone
  const row = "flex items-start justify-between gap-3 py-1.5"
  const term = "shrink-0 text-muted-foreground"
  const value = "min-w-0 text-right font-medium"
  const heading = "mb-2 text-sm font-medium tracking-tight"
  return (
    <div className={cn("grid gap-5 text-sm", className)}>
      <section aria-label="Contact summary" className="overflow-hidden rounded-xl border border-edge bg-card">
        <div aria-hidden className="h-14 bg-linear-to-r from-orange-200 via-primary/70 to-orange-300 dark:from-orange-950 dark:via-primary/50 dark:to-orange-900" />
        <div className="px-3.5 pb-3.5">
          <span className="-mt-7 inline-flex rounded-full bg-card p-1">
            <ProfileAvatar seed={name} aria-hidden="true" className="size-12" />
          </span>
          <p className="mt-1 text-base leading-tight font-medium tracking-tight">{name}</p>
          {name !== contact.phone && <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">{contact.phone}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            <StatusBadge status={conversation.status} />
            {contact.isSample && <Pill>Sample contact</Pill>}
          </div>
        </div>
      </section>
      <section>
        <h3 className={heading}>Customer at a glance</h3>
        <dl className="divide-y divide-edge">
          <div className={row}><dt className={term}>Phone</dt><dd className={cn(value, "tabular-nums")}>{contact.phone}</dd></div>
          {contact.email && <div className={row}><dt className={term}>Email</dt><dd className={cn(value, "break-all")}>{contact.email}</dd></div>}
          <div className={row}><dt className={term}>Consent</dt><dd><StatusBadge status={contact.consent.status} /></dd></div>
          {contact.preferredService && <div className={row}><dt className={term}>Preferred service</dt><dd className={value}>{contact.preferredService}</dd></div>}
          {contact.leadDate && <div className={row}><dt className={term}>Requested date</dt><dd className={value}>{contact.leadDate}</dd></div>}
          {contact.leadBudget && <div className={row}><dt className={term}>Budget</dt><dd className={value}>{contact.leadBudget}</dd></div>}
          {contact.lastInteractionAt && <div className={row}><dt className={term}>Last interaction</dt><dd className={value}><RelativeTime at={contact.lastInteractionAt} /></dd></div>}
          {contact.lastVisitAt && <div className={row}><dt className={term}>Last visit</dt><dd className={value}><RelativeTime at={contact.lastVisitAt} /></dd></div>}
        </dl>
      </section>
      <ContextTools panel={panel} members={members} onOpen={onOpen} />
      <section>
        <h3 className={heading}>How they got here</h3>
        <dl className="divide-y divide-edge">
          <div className={row}><dt className={term}>Lead source</dt><dd className={cn(value, "capitalize")}>{contact.source.replaceAll("_", " ")}</dd></div>
          {campaign && <div className={row}><dt className={term}>Last campaign</dt><dd className={value}>{campaign.name}</dd></div>}
          {conversions[0] && <div className={row}><dt className={term}>Last conversion</dt><dd className={cn(value, "capitalize")}>{conversions[0].type}</dd></div>}
          {activeRun && <div className={row}><dt className={term}>Automation</dt><dd className={value}>Active run</dd></div>}
        </dl>
      </section>
      {notes.length > 0 && <section><h3 className={heading}>Contact notes</h3><ul className="grid gap-2">{notes.slice(0, 3).map(note => <li className="rounded-lg bg-muted/50 px-3 py-2 whitespace-pre-wrap break-words text-muted-foreground" key={note._id}>{note.body}</li>)}</ul></section>}
      <OpenTasks tasks={tasks} />
      {timeline.length > 0 && (
        <section>
          <h3 className={heading}>Recent activity</h3>
          <ul className="ml-1.5 grid border-l border-edge">
            {timeline.slice(0, 4).map(item => (
              <li key={item._id} className="relative py-2 pl-4 text-muted-foreground before:absolute before:top-3 before:-left-[5.5px] before:size-2.5 before:rounded-full before:border-2 before:border-primary before:bg-card">{item.summary}</li>
            ))}
          </ul>
        </section>
      )}
      <Link className={buttonVariants({ variant: "outline", size: "sm", className: "w-full" })} href={deepLinks.contact(contact._id)}>View contact profile</Link>
    </div>
  )
}
