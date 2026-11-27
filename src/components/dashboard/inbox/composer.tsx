"use client"

import { useRef, useState } from "react"
import { insertAtTop, useAction, useConvexConnectionState, useMutation } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { toast } from "sonner"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { smsCredits } from "../../../../convex/lib/rates"
import { smsSegments } from "../../../../convex/lib/sms"
import { useInboxTime } from "./conversation-list"
import { FollowUpDialog, type FollowUpFields, type InboxMember } from "./follow-up-dialog"
import { SavedRepliesDialog } from "./saved-replies"
import { InboxSmartHelper } from "./smart-helper"
import type { WorkflowAction } from "./workflow"
import { useRunAction, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import Link from "next/link"

export type ContactPanel = FunctionReturnType<typeof api.inbox.queries.contactPanel>
export type Channel = "whatsapp" | "sms"

export function Composer({ panel, members, onWorkflow }: {
  panel: ContactPanel
  members: InboxMember[]
  onWorkflow: (action: WorkflowAction) => void
}) {
  const { business, businessId, member, entitlements } = useWorkspace()
  const now = useInboxTime()
  const { contact, conversation, channels } = panel
  const reachable = channels.filter(item => item.type !== "whatsapp" || contact.whatsapp !== "no")
  const [selectedChannel, setChannel] = useState<Channel>(conversation.lastChannel)
  const channel = reachable.find(item => item.type === selectedChannel) ?? reachable[0]
  const type = channel?.type ?? conversation.lastChannel
  const [note, setNote] = useState(false)
  const [replyBody, setReplyBody] = useState("")
  const [noteBody, setNoteBody] = useState("")
  const body = note ? noteBody : replyBody
  const [templateId, setTemplateId] = useState<Id<"templates">>()
  const [variables, setVariables] = useState<Record<string, string>>({})
  const [file, setFile] = useState<File>()
  const [busy, setBusy] = useState(false)
  const [savedRepliesOpen, setSavedRepliesOpen] = useState(false)
  const [followUpOpen, setFollowUpOpen] = useState(false)
  const [smartOpen, setSmartOpen] = useState(false)
  const smartButton = useRef<HTMLButtonElement>(null)
  const smartFinalFocus = useRef<HTMLElement | null>(null)
  const replyInput = useRef<HTMLTextAreaElement>(null)
  const templateSelect = useRef<HTMLSelectElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const request = useRef<{ id: string; attachmentId?: Id<"inboxAttachments"> } | undefined>(undefined)
  const send = useMutation(api.inbox.mutations.sendMessage).withOptimisticUpdate((localQueryStore, args) => {
    if (!args.body || !args.channel || !args.requestId) return
    const createdAt = Date.now()
    insertAtTop({
      localQueryStore,
      paginatedQuery: api.inbox.queries.messages,
      argsToMatch: { businessId: args.businessId, conversationId: args.conversationId },
      item: {
        _id: `pending-${args.requestId}` as Id<"messages">,
        _creationTime: createdAt,
        businessId: args.businessId,
        conversationId: args.conversationId,
        contactId: contact._id,
        channelType: args.channel,
        body: args.body,
        kind: "text",
        direction: "outbound",
        status: "queued",
        attempts: 0,
        sourceType: "agent",
        authorName: member.name,
        mediaUrl: undefined,
        sourceLabel: undefined,
        demo: channel?.demo ?? false,
        createdAt,
      },
    })
  })
  const addNote = useMutation(api.inbox.mutations.addNote)
  const upload = useAction(api.inbox.media.upload)
  const run = useRunAction()
  const closedWindow = type === "whatsapp" && (conversation.waWindowExpiresAt ?? 0) <= now
  const templates = useWorkspaceQuery(api.templates.queries.listForPicker, !note && channel && type === "whatsapp" ? { channel: type, approvedOnly: true } : "skip")
  const template = type === "whatsapp" ? templates?.find(item => item._id === templateId) : undefined
  const stopped = contact.consent.status === "do_not_message" || !!contact.optOut[type]
  const noConsent = contact.consent.status !== "granted" && contact.consent.status !== "service_only"
    && (contact.lastInboundAt === undefined || now - contact.lastInboundAt > 7 * 86400000)
  const text = body.trim()
  const connection = useConvexConnectionState()
  const reconnecting = connection.hasEverConnected && !connection.isWebSocketConnected
  const segments = smsSegments(text).segments
  const cost = channel?.demo ? 0 : smsCredits(segments, contact.phoneCountry, business.country)
  const canSend = note ? !!text : !!channel && !stopped && !noConsent && conversation.status !== "spam"
    && cost <= (type === "sms" ? panel.smsCreditsAvailable : Infinity)
    && (!!template || !closedWindow && (!!text || !!file))
  const args = { businessId, conversationId: conversation._id }
  const canInsertReply = !note && !!channel && !stopped && !noConsent && conversation.status !== "spam" && !template && !closedWindow

  function insertReply(value: string) {
    const next = replyBody ? replyBody + "\n" + value : value
    if (next.length > 4096) {
      toast.error("Keep the reply within 4,096 characters.")
      return false
    }
    setReplyBody(next)
    request.current = undefined
    return true
  }

  function openWorkflow(action: WorkflowAction) {
    smartFinalFocus.current = null
    setSmartOpen(false)
    onWorkflow(action)
  }

  function clearOptions() {
    request.current = undefined
    setTemplateId(undefined)
    setVariables({})
    setFile(undefined)
    if (fileInput.current) fileInput.current.value = ""
  }

  async function submit(followUp?: FollowUpFields): Promise<boolean> {
    if (!canSend || busy || reconnecting) return false
    setBusy(true)
    try {
      if (note) {
        const result = await run(() => addNote({ ...args, body: text }))
        if (result) setNoteBody("")
        return !!result
      } else {
        const attempt = request.current ??= { id: crypto.randomUUID() }
        const result = await run(async () => {
          if (file && !attempt.attachmentId) {
            attempt.attachmentId = await upload({ ...args, fileName: file.name, bytes: await file.arrayBuffer() })
          }
          return send({
            ...args,
            channel: type,
            body: template ? undefined : text || undefined,
            templateId: template?._id,
            templateVars: template ? Object.fromEntries(Object.entries(variables).filter(([, value]) => value.trim())) : undefined,
            attachmentId: attempt.attachmentId,
            requestId: attempt.id,
            followUp,
          })
        })
        if (!result) return false
        if (followUp) toast.success("Reply queued and follow-up scheduled")
        else if (result.deferredUntil) toast.success("Message scheduled")
      }
      setReplyBody("")
      clearOptions()
      return true
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <form className="space-y-2 overflow-y-auto border-t bg-background p-3" onSubmit={event => { event.preventDefault(); void submit() }}>
        <div className="flex flex-wrap items-center gap-2">
          {!note && reachable.length > 0 && (
            <select aria-label="Reply channel" className="h-8 rounded-md border bg-background px-2 text-sm" value={type} disabled={busy}
              onChange={event => { setChannel(event.target.value as Channel); clearOptions() }}>
              {reachable.map(item => <option key={item.id} value={item.type}>{item.type === "sms" ? "SMS" : "WhatsApp"}{item.demo ? " (demo)" : ""}</option>)}
            </select>
          )}
          <Button type="button" variant="outline" size="sm" aria-pressed={note} disabled={busy}
            onClick={() => { setNote(!note) }}>{note ? "Back to reply" : "Add private note"}</Button>
          {!note && entitlements.features.saved_replies && (
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setSavedRepliesOpen(true)}>Saved replies</Button>
          )}
          <Button ref={smartButton} type="button" variant="outline" size="sm" aria-haspopup="dialog" aria-expanded={smartOpen}
            disabled={busy || business.deletionRequestedAt !== undefined} onClick={() => {
              smartFinalFocus.current = smartButton.current
              setSmartOpen(true)
            }}>Smart helper</Button>
        </div>
        {!note && (stopped || noConsent || !channel || conversation.status === "spam") ? (
          <p className="text-sm text-muted-foreground">
            {stopped ? "This contact opted out of messages on this channel."
              : !channel ? "Connect a reachable channel to reply."
              : noConsent ? "This contact has no service consent or recent inbound message."
              : "Reopen this conversation before replying."}
          </p>
        ) : (
          <>
            {!note && closedWindow && <p className="text-sm text-muted-foreground">The 24-hour reply window has closed. Send an approved template to restart the conversation.</p>}
            {!note && type === "whatsapp" && (
              <select ref={templateSelect} aria-label="Approved WhatsApp template" className="h-8 w-full rounded-md border bg-background px-2 text-sm" disabled={busy}
                value={templateId ?? ""} onChange={event => { clearOptions(); setTemplateId((event.target.value || undefined) as Id<"templates"> | undefined) }}>
                <option value="">{closedWindow ? "Choose an approved template" : "Write a reply or choose a template"}</option>
                {templates?.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}
              </select>
            )}
            {!note && closedWindow && templates?.length === 0 && <Link href="/dashboard/templates" className="text-sm underline">Manage templates</Link>}
            {template && !note && (
              <div className="space-y-2 rounded-md border p-2 text-sm">
                <p className="whitespace-pre-wrap">{template.body}</p>
                {template.variables.map(variable => (
                  <label className="block" key={variable}>{variable}
                    <Input placeholder="Use contact or workspace value" disabled={busy} value={variables[variable] ?? ""} onChange={event => {
                      request.current = undefined
                      setVariables({ ...variables, [variable]: event.target.value })
                    }} />
                  </label>
                ))}
              </div>
            )}
            {(note || (!template && !closedWindow)) && (
              <Textarea ref={replyInput} aria-label={note ? "Private note" : "Reply"} placeholder={note ? "Write a private note…" : "Write a reply…"} maxLength={4096} value={body}
                disabled={busy} onChange={event => {
                  if (note) setNoteBody(event.target.value)
                  else {
                    setReplyBody(event.target.value)
                    request.current = undefined
                  }
                }}
                onKeyDown={event => {
                  if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey &&
                    canInsertReply && entitlements.features.saved_replies && !body && !event.nativeEvent.isComposing) {
                    event.preventDefault()
                    setSavedRepliesOpen(true)
                    return
                  }
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault()
                    void submit()
                  }
                }} />
            )}
            {!note && type === "sms" && (
              <div className="text-xs text-muted-foreground">
                {text.length} characters · {segments} {segments === 1 ? "segment" : "segments"} · {cost} {cost === 1 ? "credit" : "credits"}
                {cost > panel.smsCreditsAvailable && <p className="text-destructive">Insufficient SMS credits.</p>}
                {channel && !channel.twoWay && <p>Replies cannot arrive on this SMS channel.</p>}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {!note && type === "whatsapp" && !closedWindow && !template && (
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <Input ref={fileInput} aria-label="Attach image or PDF" className="min-w-0 max-w-56" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"
                    disabled={busy} onChange={event => {
                      const next = event.target.files?.[0]
                      if (next && (!next.size || next.size > 5 * 1024 * 1024)) {
                        toast.error("Choose an attachment up to 5 MB.")
                        event.target.value = ""
                        return
                      }
                      request.current = undefined
                      setFile(next)
                    }} />
                  {file && <Button className="max-w-44 truncate" title={file.name} type="button" variant="ghost" size="sm" disabled={busy}
                    onClick={() => { setFile(undefined); request.current = undefined; if (fileInput.current) fileInput.current.value = "" }}>Remove {file.name}</Button>}
                </div>
              )}
              <div className="ml-auto flex flex-wrap justify-end gap-2">
                {!note && <Button size="sm" type="button" variant="outline" disabled={busy || reconnecting || !canSend || !members.length}
                  onClick={() => setFollowUpOpen(true)}>Send and schedule follow-up</Button>}
                <Button size="sm" disabled={busy || reconnecting || !canSend} type="submit">{busy ? "Saving…" : note ? "Save note" : "Send"}</Button>
              </div>
            </div>
          </>
        )}
      </form>
      {savedRepliesOpen && entitlements.features.saved_replies && <SavedRepliesDialog onClose={() => setSavedRepliesOpen(false)} onInsert={canInsertReply ? value => {
        if (insertReply(value)) setSavedRepliesOpen(false)
      } : undefined} />}
      <InboxSmartHelper open={smartOpen} onOpenChange={setSmartOpen} finalFocus={smartFinalFocus} panel={panel}
        onInsertReply={canInsertReply && !busy ? value => {
          if (!insertReply(value)) return
          smartFinalFocus.current = replyInput.current
          setSmartOpen(false)
        } : undefined}
        actions={{
          assign: members.length ? () => openWorkflow("assign") : undefined,
          follow_up: members.length ? () => openWorkflow("follow-up") : undefined,
          convert: conversation.status !== "converted" && conversation.status !== "spam" ? () => openWorkflow("convert") : undefined,
          template: type === "whatsapp" && !note && !stopped && !noConsent && conversation.status !== "spam" && templates?.length ? () => {
            smartFinalFocus.current = templateSelect.current
            setSmartOpen(false)
          } : undefined,
        }} />
      {followUpOpen && <FollowUpDialog members={members} assignee={conversation.assigneeUserId}
        mode="send" onClose={() => setFollowUpOpen(false)} onSave={submit} />}
    </>
  )
}
