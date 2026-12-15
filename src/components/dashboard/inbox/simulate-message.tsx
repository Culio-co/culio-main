"use client"

import { cn } from "@/lib/utils"
import { selectClassName } from "@/components/dashboard/kit"
import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useMutation } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { useRunAction, useWorkspace } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { deepLinks } from "@/lib/dashboard/deep-links"
import type { Channel } from "./composer"

type DemoChannel = { type: Channel; demo: boolean; status: string }

export function SimulateMessage({ channels, conversationId, defaultChannel, sampleContact }: {
  channels?: DemoChannel[]
  sampleContact?: boolean
  conversationId?: Id<"conversations">
  defaultChannel?: Channel
}) {
  const connected = channels?.filter(channel => channel.status === "connected")
  const demo = connected?.filter(channel => channel.demo)
  if (!demo?.length || (!sampleContact && connected?.some(channel => !channel.demo))) return null
  const types = [...new Set(demo.map(channel => channel.type))]
  return <SimulationForm channels={types} conversationId={conversationId} defaultChannel={defaultChannel} />
}

function SimulationForm({ channels, conversationId, defaultChannel = "whatsapp" }: {
  channels: Channel[]
  conversationId?: Id<"conversations">
  defaultChannel?: Channel
}) {
  const { businessId } = useWorkspace()
  const params = useSearchParams()
  const router = useRouter()
  const run = useRunAction()
  const simulate = useMutation(api.inbox.mutations.simulateInbound)
  const start = useMutation(api.channels.mutations.simulateInbound)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [phone, setPhone] = useState("")
  const [body, setBody] = useState("")
  const [selected, setChannel] = useState<Channel>(defaultChannel)
  const channel = selected && channels.includes(selected) ? selected : channels[0]

  async function submit() {
    if (busy) return
    setBusy(true)
    try {
      if (conversationId) {
        const result = await run(() => simulate({ businessId, conversationId, channel, body: body.trim() }))
        if (!result) return
      } else {
        const result = await run(() => start({ businessId, phone: phone.trim(), body: body.trim(), channelType: channel }))
        if (!result) return
        const next = new URLSearchParams(params)
        next.delete("contactId")
        router.push(deepLinks.conversation(result.conversationId) + (next.size ? `?${next}` : ""))
      }
      setOpen(false)
      setPhone("")
      setBody("")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value) }}>
      <DialogTrigger aria-label="Simulate customer message" render={<Button variant="outline" size="sm" />}>
        <span className="sm:hidden">Simulate message</span>
        <span className="hidden sm:inline">Simulate customer message</span>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Simulate customer message</DialogTitle>
        <DialogDescription>Receive a test message on your demo channel.</DialogDescription>
        <form className="grid gap-3" onSubmit={event => { event.preventDefault(); void submit() }}>
          {!conversationId && <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">Customer phone</span><Input type="tel" name="phone" required value={phone} disabled={busy} onChange={event => setPhone(event.target.value)} /></label>}
          <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">Channel</span>
            <select className={cn(selectClassName, "w-full")} value={channel} disabled={busy} onChange={event => setChannel(event.target.value as Channel)}>
              {channels.map(type => <option key={type} value={type}>{type === "sms" ? "SMS" : "WhatsApp"}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">Message</span><Textarea required value={body} maxLength={4096} disabled={busy} onChange={event => setBody(event.target.value)} /></label>
          <Button size="md" className="w-fit" loading={busy} loadingText="Sending…" disabled={!body.trim() || (!conversationId && !phone.trim())} type="submit">Simulate message</Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
