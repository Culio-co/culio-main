"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { IconArrowLeft } from "@tabler/icons-react"
import { useMutation } from "convex/react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { DashboardQueryBoundary, ListSkeleton, RelativeTime, StatusBadge, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { ChannelGlyph } from "@/components/dashboard/messaging/channel-icon"
import { MessageBubble } from "@/components/dashboard/messaging/message-bubble"
import { Button } from "@/components/ui/button"
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { useMediaQuery } from "@/components/dashboard/kit/use-media-query"
import { deepLinks } from "@/lib/dashboard/deep-links"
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
  const showListPane = useMediaQuery(tablet)
  const showContextPane = useMediaQuery(desktop)
  const list = <ConversationList selected={conversationId} />
  const mainMinSize = showContextPane && conversationId ? "32rem" : showListPane ? "17.5rem" : "0%"
  const main = conversationId ? (
    <DashboardQueryBoundary key={conversationId} title="Conversation couldn’t load" unavailable="Conversation unavailable"
      back={{ href: inboxUrl("/dashboard/inbox", new URLSearchParams(params)), label: "Back to Inbox" }} className="m-3">
      <Thread conversationId={conversationId} tabletOrLarger={showListPane} desktopContext={showContextPane} />
    </DashboardQueryBoundary>
  ) : (
    <section className="grid h-full flex-1 place-content-center p-6 text-center">
      {contactId ? <StartConversation key={contactId} contactId={contactId} /> : <p className="text-sm text-muted-foreground">Choose a conversation to see its messages.</p>}
    </section>
  )
  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-hidden border-b bg-background">
      <ResizablePanelGroup orientation="horizontal">
        {showListPane && (
          <ResizablePanel id="conversation-list" defaultSize="30%" minSize="13.4375rem" maxSize="30rem">{list}</ResizablePanel>
        )}
        {showListPane && <ResizableHandle />}
        <ResizablePanel id="conversation-main" minSize={mainMinSize}>
          {showListPane || conversationId || contactId ? main : list}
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
    <div className="space-y-3">
      <p>Open a new thread for this contact.</p>
      <Button loading={busy} onClick={async () => {
        setBusy(true)
        try {
          const id = await run(() => start({ businessId, contactId }))
          if (id) router.replace(inboxUrl(deepLinks.conversation(id), new URLSearchParams(params)))
        } finally {
          setBusy(false)
        }
      }}>Start conversation</Button>
      <Link className="block text-sm underline" href={deepLinks.contact(contactId)}>Back to contact</Link>
      <Link className="block text-sm underline md:hidden" href={inboxUrl("/dashboard/inbox", new URLSearchParams(params))}>Back to Inbox</Link>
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
    <section aria-label="Conversation" className="flex h-full min-w-0 flex-col">
      <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b px-3 py-1.5 md:py-2.5">
        <Link href={inboxUrl("/dashboard/inbox", new URLSearchParams(params))} aria-label="Back to Inbox"
          className="grid size-10 shrink-0 place-items-center rounded-md hover:bg-muted md:hidden">
          <IconArrowLeft className="size-4.75" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1 basis-[calc(100%-3rem)] md:basis-full xl:basis-auto">
          <h2 className="truncate font-semibold">{name ?? "Conversation"}{contact?.isSample && <span className="ml-2 text-xs font-normal text-muted-foreground">(Sample)</span>}</h2>
          {panel && <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <ChannelGlyph channel={panel.conversation.lastChannel} />
            {name !== panel.contact.phone && <span>{panel.contact.phone}</span>}<StatusBadge status={panel.conversation.status} />
          </div>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SimulateMessage channels={channels} conversationId={conversationId} defaultChannel={panel?.conversation.lastChannel} sampleContact={contact?.isSample} />
          {panel && (desktopContext ? (
            <Button variant="outline" size="sm" aria-expanded={contextOpen} onClick={() => setContextOpen(value => !value)}>
              {contextOpen ? "Hide details" : "Contact details"}
            </Button>
          ) : (
            <SheetTrigger render={<Button variant="outline" size="sm" />}>Contact details</SheetTrigger>
          ))}
        </div>
        {panel && <ThreadActions panel={panel} members={members} onOpen={setAction} />}
      </header>
      {panel && failures.length > 0 && <FailedDeliveries failures={failures} contactId={panel.contact._id} />}
      {canPage && (
        <div className="flex justify-center border-b px-3 py-1">
          <Button variant="ghost" size="xs" loading={status === "LoadingMore"} onClick={() => loadMore(40)}>Load older messages</Button>
        </div>
      )}
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/25 px-3 [overflow-anchor:none] [overflow-wrap:anywhere] md:px-4" aria-label="Messages">
        {status === "LoadingFirstPage" && <ListSkeleton label="Loading messages…" className="py-3" />}
        {status === "Exhausted" && !results.length && <p role="status" className="py-4 text-sm text-muted-foreground">No messages yet. Use the composer to start the conversation.</p>}
        <div className="relative" style={{ height: virtual.getTotalSize() }}>
          {rows.map(row => {
            const index = row.index
            const message = messages[index]
            const day = date.format(message.createdAt)
            const previous = messages[index - 1]
            return (
              <div key={row.key} data-index={row.index} ref={virtual.measureElement}
                data-latest-inbound={message._id === newestInbound ? "" : undefined}
                className="absolute inset-x-0 top-0 space-y-1" style={{ transform: `translateY(${row.start}px)` }}>
                {(!previous || date.format(previous.createdAt) !== day) && <p className="py-1 text-center text-xs text-muted-foreground">{day}</p>}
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
                  <a className="text-xs underline underline-offset-4" href={message.mediaUrl} target="_blank" rel="noreferrer">Open {message.media?.fileName ?? "attachment"}</a>
                </div>}
              </div>
            )
          })}
        </div>
      </div>
      {panel && <div className="max-h-[55%] shrink-0 overflow-y-auto overscroll-contain md:max-h-[48%]"><Composer panel={panel} members={members} onWorkflow={setAction} /></div>}
    </section>
  )
  return (
    <Sheet open={!desktopContext && sheetOpen} onOpenChange={setSheetOpen}>
      <ResizablePanelGroup orientation="horizontal">
        <ResizablePanel id="thread" minSize={desktopContext ? "17.5rem" : "0%"}>{thread}</ResizablePanel>
        {panel && desktopContext && contextOpen && <ResizableHandle />}
        {panel && desktopContext && contextOpen && (
          <ResizablePanel id="contact-context" defaultSize="44%" minSize="14.375rem" maxSize="28.75rem">
            <aside aria-label="Contact context" className="h-full overflow-y-auto overscroll-contain p-4 [overflow-wrap:anywhere]">
              <h2 className="mb-3 font-semibold">Contact details</h2>
              <ContextDetails panel={panel} members={members} onOpen={setAction} />
            </aside>
          </ResizablePanel>
        )}
      </ResizablePanelGroup>
      {panel && !desktopContext && (
        <SheetContent side={tabletOrLarger ? "bottom" : "right"}
          className="max-h-dvh overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))] [overflow-wrap:anywhere] data-[side=bottom]:max-h-[80dvh] data-[side=bottom]:px-[max(1rem,calc((100vw-40rem)/2))] data-[side=right]:w-[min(90%,24rem)]">
          <SheetTitle className="pr-10">Contact details</SheetTitle>
          <ContextDetails panel={panel} members={members} onOpen={value => { setSheetOpen(false); setAction(value) }} />
        </SheetContent>
      )}
      {panel && action && <WorkflowDialog key={action} panel={panel} members={members} action={action} onClose={() => setAction(undefined)} />}
    </Sheet>
  )
}

function ContextDetails({ panel, members, onOpen }: { panel: ContactPanel; members: InboxMember[]; onOpen: (action: WorkflowAction) => void }) {
  const { contact, campaign, notes, timeline, tasks, activeRun, conversions } = panel
  return (
    <div className="space-y-4 text-sm">
      <dl className="space-y-2">
        <div><dt className="text-muted-foreground">Phone</dt><dd>{contact.phone}</dd></div>
        {contact.email && <div><dt className="text-muted-foreground">Email</dt><dd className="break-all">{contact.email}</dd></div>}
        <div><dt className="text-muted-foreground">Consent</dt><dd><StatusBadge status={contact.consent.status} /></dd></div>
        <div><dt className="text-muted-foreground">Lead source</dt><dd className="capitalize">{contact.source.replaceAll("_", " ")}</dd></div>
        {contact.preferredService && <div><dt className="text-muted-foreground">Preferred service</dt><dd>{contact.preferredService}</dd></div>}
        {contact.leadDate && <div><dt className="text-muted-foreground">Requested date</dt><dd>{contact.leadDate}</dd></div>}
        {contact.leadBudget && <div><dt className="text-muted-foreground">Budget</dt><dd>{contact.leadBudget}</dd></div>}
        {contact.lastInteractionAt && <div><dt className="text-muted-foreground">Last interaction</dt><dd><RelativeTime at={contact.lastInteractionAt} /></dd></div>}
        {contact.lastVisitAt && <div><dt className="text-muted-foreground">Last visit</dt><dd><RelativeTime at={contact.lastVisitAt} /></dd></div>}
        {campaign && <div><dt className="text-muted-foreground">Last campaign</dt><dd>{campaign.name}</dd></div>}
        {conversions[0] && <div><dt className="text-muted-foreground">Last conversion</dt><dd className="capitalize">{conversions[0].type}</dd></div>}
        {activeRun && <div><dt className="text-muted-foreground">Automation</dt><dd>Active run</dd></div>}
      </dl>
      <ContextTools panel={panel} members={members} onOpen={onOpen} />
      {notes.length > 0 && <section><h3 className="font-medium">Contact notes</h3><ul className="space-y-2">{notes.slice(0, 3).map(note => <li className="whitespace-pre-wrap break-words text-muted-foreground" key={note._id}>{note.body}</li>)}</ul></section>}
      <OpenTasks tasks={tasks} />
      {timeline.length > 0 && <section><h3 className="font-medium">Recent activity</h3><ul className="space-y-2">{timeline.slice(0, 4).map(item => <li className="text-muted-foreground" key={item._id}>{item.summary}</li>)}</ul></section>}
      <Link className="inline-block underline underline-offset-4" href={deepLinks.contact(contact._id)}>View contact profile</Link>
    </div>
  )
}
