"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { useMutation } from "convex/react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { RelativeTime, StatusBadge, useRunAction, useWorkspace, useWorkspacePaginatedQuery, useWorkspaceQuery } from "@/components/dashboard/kit"
import { ChannelGlyph } from "@/components/dashboard/messaging/channel-icon"
import { MessageBubble } from "@/components/dashboard/messaging/message-bubble"
import { Button } from "@/components/ui/button"
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { Composer, type ContactPanel } from "./composer"
import { ConversationList, inboxUrl } from "./conversation-list"
import { SimulateMessage } from "./simulate-message"
import { ContextTools, OpenTasks, ThreadActions, WorkflowDialog, type WorkflowAction } from "./workflow"
import type { InboxMember } from "./follow-up-dialog"

const tablet = "(min-width: 768px)"
const desktop = "(min-width: 1280px)"

function useMedia(query: string) {
  return useSyncExternalStore(
    notify => {
      const media = window.matchMedia(query)
      media.addEventListener("change", notify)
      return () => media.removeEventListener("change", notify)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

export function Inbox({ conversationId }: { conversationId?: Id<"conversations"> }) {
  const { businessId, can } = useWorkspace()
  if (!can("inbox.manage")) return <p className="p-6">You don’t have access to the Inbox.</p>
  return <WorkspaceInbox key={businessId} conversationId={conversationId} />
}

function WorkspaceInbox({ conversationId }: { conversationId?: Id<"conversations"> }) {
  const params = useSearchParams()
  const contactId = params.get("contactId") as Id<"contacts"> | null
  const hasRoom = useMedia(tablet)
  const list = <ConversationList selected={conversationId} />
  const main = conversationId ? <Thread key={conversationId} conversationId={conversationId} /> : (
    <section className="grid h-full flex-1 place-content-center p-6 text-center">
      {contactId ? <StartConversation key={contactId} contactId={contactId} /> : <p className="text-sm text-muted-foreground">Choose a conversation to see its messages.</p>}
    </section>
  )
  return (
    <div className="h-[max(30rem,calc(100dvh-10rem))] min-w-0 overflow-hidden border-b bg-background">
      {hasRoom ? (
        <ResizablePanelGroup orientation="horizontal">
          <ResizablePanel id="conversation-list" defaultSize="320px" minSize="225px" maxSize="480px" groupResizeBehavior="preserve-pixel-size">{list}</ResizablePanel>
          <ResizableHandle />
          <ResizablePanel id="conversation-main" minSize="300px">{main}</ResizablePanel>
        </ResizablePanelGroup>
      ) : conversationId || contactId ? main : list}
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
      <Button disabled={busy} onClick={async () => {
        setBusy(true)
        try {
          const id = await run(() => start({ businessId, contactId }))
          if (id) router.replace(inboxUrl(deepLinks.conversation(id), new URLSearchParams(params)))
        } finally {
          setBusy(false)
        }
      }}>{busy ? "Opening…" : "Start conversation"}</Button>
      <Link className="block text-sm underline" href={deepLinks.contact(contactId)}>Back to contact</Link>
    </div>
  )
}

function Thread({ conversationId }: { conversationId: Id<"conversations"> }) {
  const { businessId, business } = useWorkspace()
  const params = useSearchParams()
  const desktopContext = useMedia(desktop)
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
      <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2.5">
        <Link href={inboxUrl("/dashboard/inbox", new URLSearchParams(params))} className="text-sm underline md:hidden">Inbox</Link>
        <div className="min-w-0 flex-1 basis-[calc(100%-3rem)] sm:basis-auto">
          <h2 className="truncate font-semibold">{name ?? "Conversation"}{contact?.isSample && <span className="ml-2 text-xs font-normal text-muted-foreground">(Sample)</span>}</h2>
          {panel && <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <ChannelGlyph channel={panel.conversation.lastChannel} />
            {name !== panel.contact.phone && <span>{panel.contact.phone}</span>}<StatusBadge status={panel.conversation.status} />
          </div>}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <SimulateMessage channels={channels} conversationId={conversationId} defaultChannel={panel?.conversation.lastChannel} sampleContact={contact?.isSample} />
          {panel && <Button variant="outline" size="sm" aria-expanded={desktopContext ? contextOpen : sheetOpen}
            onClick={() => desktopContext ? setContextOpen(value => !value) : setSheetOpen(true)}>
            {desktopContext && contextOpen ? "Hide details" : "Contact details"}
          </Button>}
        </div>
        {panel && <ThreadActions panel={panel} members={members} onOpen={setAction} />}
      </header>
      {canPage && (
        <div className="flex justify-center border-b px-3 py-1">
          <Button variant="ghost" size="xs" disabled={status === "LoadingMore"} onClick={() => loadMore(40)}>Load older messages</Button>
        </div>
      )}
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto bg-muted/25 px-4 [overflow-anchor:none]" aria-label="Messages">
        {status === "LoadingFirstPage" && <p className="py-4 text-sm" role="status">Loading messages…</p>}
        {status === "Exhausted" && !results.length && <p className="py-4 text-sm text-muted-foreground">No messages yet.</p>}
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
      {panel && <div className="max-h-[48%] shrink-0 overflow-y-auto"><Composer panel={panel} members={members} /></div>}
    </section>
  )
  return (
    <>
      {desktopContext ? (
        <ResizablePanelGroup orientation="horizontal">
          <ResizablePanel id="thread" minSize="320px">{thread}</ResizablePanel>
          {panel && contextOpen && <ResizableHandle />}
          {panel && contextOpen && (
            <ResizablePanel id="contact-context" defaultSize="340px" minSize="230px" maxSize="460px" groupResizeBehavior="preserve-pixel-size">
              <aside aria-label="Contact context" className="h-full overflow-y-auto p-4">
                <h2 className="mb-3 font-semibold">Contact details</h2>
                <ContextDetails panel={panel} members={members} onOpen={value => { setSheetOpen(false); setAction(value) }} />
              </aside>
            </ResizablePanel>
          )}
        </ResizablePanelGroup>
      ) : thread}
      {panel && !desktopContext && (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent className="overflow-y-auto p-4">
            <SheetTitle className="pr-10">Contact details</SheetTitle>
            <ContextDetails panel={panel} members={members} onOpen={value => { setSheetOpen(false); setAction(value) }} />
          </SheetContent>
        </Sheet>
      )}
      {panel && action && <WorkflowDialog key={action} panel={panel} members={members} action={action} onClose={() => setAction(undefined)} />}
    </>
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
