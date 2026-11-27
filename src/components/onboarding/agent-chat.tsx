"use client"

import { cn } from "@/lib/utils"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { IconArrowUp } from "@tabler/icons-react"
import {
    agentPreviewHistoryLimit,
    agentPreviewMessageLimit,
    type AgentPreviewEvent,
} from "@/lib/agent-preview"
import ActivateAgentButton from "./activate-agent-button"
import {
    appendPreviewMessage,
    useWorkspacePreview,
    type AgentConfiguration,
    type WorkspacePreview,
} from "./workspace-preview-store"

const replyError = "Your agent couldn’t reply. Please try again."

async function readReply(response: Response, onDraft: (text: string) => void) {
    const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader()
    if (!reader) throw new Error("Missing preview stream")

    let buffer = ""
    let reply = ""
    try {
        while (true) {
            const { value, done } = await reader.read()
            if (done) throw new Error("Incomplete preview stream")
            buffer += value
            const lines = buffer.split("\n")
            buffer = lines.pop() ?? ""
            for (const line of lines) {
                const event: AgentPreviewEvent = JSON.parse(line)
                switch (event.type) {
                    case "delta":
                        reply += event.text
                        onDraft(reply)
                        break
                    case "done":
                        if (!reply.trim()) throw new Error("Empty preview reply")
                        return { reply: reply.trim() }
                    case "error":
                        return { error: event.message }
                }
            }
        }
    } finally {
        await reader.cancel().catch(() => {})
    }
}

export default function AgentChat({
    userId,
    agent,
    ready = true,
    hasPaidAccess,
}: {
    userId: string
    agent: AgentConfiguration
    ready?: boolean
    hasPaidAccess: boolean
}) {
    const preview = useWorkspacePreview(userId)
    const messages = preview?.messages
    const [input, setInput] = useState("")
    const [sending, setSending] = useState(false)
    const [draft, setDraft] = useState("")
    const [error, setError] = useState("")
    const request = useRef<AbortController | null>(null)
    const bottom = useRef<HTMLDivElement>(null)
    const awaitingReply = messages?.at(-1)?.role === "user"

    useEffect(
        () => () => {
            request.current?.abort()
        },
        [],
    )
    useEffect(() => {
        bottom.current?.scrollIntoView({ block: "nearest", behavior: "instant" })
    }, [messages, sending, draft, error])

    async function requestReply(current: WorkspacePreview) {
        if (request.current) return
        const controller = new AbortController()
        request.current = controller
        setSending(true)
        setDraft("")
        setError("")

        try {
            const response = await fetch("/api/onboarding/agent-preview", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    agent: current.agent,
                    category: current.business.category || "Other",
                    subcategory: current.business.subcategory,
                    website: current.business.website?.slice(0, 500),
                    messages: current.messages.slice(-agentPreviewHistoryLimit),
                }),
                signal: controller.signal,
            })
            if (!response.ok) {
                const data = await response.json()
                if (!controller.signal.aborted)
                    setError(typeof data.error === "string" ? data.error : replyError)
                return
            }
            const result = await readReply(response, (text) => {
                if (!controller.signal.aborted) setDraft(text)
            })
            if (controller.signal.aborted) return
            if (result.reply !== undefined)
                appendPreviewMessage(userId, current, { role: "agent", text: result.reply })
            else setError(result.error)
        } catch {
            if (!controller.signal.aborted) setError(replyError)
        } finally {
            request.current = null
            if (!controller.signal.aborted) setSending(false)
        }
    }

    function send(event: FormEvent) {
        event.preventDefault()
        const message = input.trim()
        if (!message || !ready || !preview || request.current) return

        const next = appendPreviewMessage(userId, preview, { role: "user", text: message })
        if (!next) return
        setInput("")
        void requestReply(next)
    }

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <div
                role="log"
                aria-label="Conversation with your agent"
                aria-live="polite"
                className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-6 sm:px-7"
            >
                {messages?.map((message, index) => (
                    <div
                        key={index}
                        className={cn(
                            "flex",
                            message.role === "user" ? "justify-end" : "justify-start",
                        )}
                    >
                        <div
                            className={cn(
                                "max-w-[88%] rounded-2xl px-4 py-3 text-[13px] leading-relaxed",
                                message.role === "user"
                                    ? "rounded-br-sm bg-primary/10"
                                    : "rounded-bl-sm bg-muted",
                            )}
                        >
                            <p className="mb-1 text-[10px] font-medium text-muted-foreground">
                                {message.role === "agent" ? agent.name : "You"}
                            </p>
                            <p className="whitespace-pre-wrap select-text">{message.text}</p>
                        </div>
                    </div>
                ))}
                {sending && (
                    <div className="mr-8 w-fit max-w-[88%] rounded-2xl rounded-bl-sm bg-muted px-4 py-3">
                        <p className="mb-1 text-[10px] font-medium text-muted-foreground">
                            {agent.name}
                        </p>
                        {draft ? (
                            <p
                                aria-hidden="true"
                                className="text-[13px] leading-relaxed whitespace-pre-wrap select-text"
                            >
                                {draft}
                            </p>
                        ) : (
                            <div
                                role="status"
                                aria-label={`${agent.name} is typing`}
                                className="flex h-5 items-center gap-1"
                            >
                                {[0, 1, 2].map((index) => (
                                    <span
                                        key={index}
                                        className="size-1.5 rounded-full bg-neutral nth-2:[animation-delay:120ms]
                                                   nth-3:[animation-delay:240ms] motion-safe:animate-bounce"
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                )}
                {awaitingReply && !sending && (
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span>{error || "Waiting for an agent reply."}</span>
                        <button
                            type="button"
                            disabled={!ready}
                            onClick={() => preview && void requestReply(preview)}
                            className="cursor-pointer font-medium text-primary underline underline-offset-2
                                       disabled:cursor-default disabled:opacity-50"
                        >
                            Retry
                        </button>
                    </div>
                )}
                <div ref={bottom} />
            </div>
            <div className="shrink-0 px-5 pb-5 sm:px-7">
                <form
                    onSubmit={send}
                    className="flex items-end gap-2 rounded-xl border border-border bg-card p-2 shadow-[0_2px_6px]
                               shadow-foreground/2 focus-within:border-primary/70"
                >
                    <textarea
                        aria-label="Message your agent"
                        rows={1}
                        maxLength={agentPreviewMessageLimit}
                        value={input}
                        onChange={(event) => setInput(event.target.value)}
                        onKeyDown={(event) => {
                            if (
                                event.key === "Enter" &&
                                !event.shiftKey &&
                                !event.nativeEvent.isComposing
                            )
                                send(event)
                        }}
                        placeholder={`Message ${agent.name}…`}
                        className="max-h-24 min-h-8 min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 text-xs
                                   outline-none select-text"
                    />
                    <button
                        type="submit"
                        aria-label="Send message"
                        disabled={!ready || !input.trim() || sending}
                        className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-primary
                                   text-primary-foreground disabled:cursor-default disabled:opacity-35"
                    >
                        <IconArrowUp size={16} />
                    </button>
                </form>
                <ActivateAgentButton
                    agentName={agent.name}
                    hasPaidAccess={hasPaidAccess}
                    className="mt-4 h-10 w-full rounded-[10px]! text-xs"
                />
            </div>
        </div>
    )
}
