"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { useReducedMotion } from "motion/react"
import { IconArrowUp } from "@tabler/icons-react"
import ActivateAgentButton from "./activate-agent-button"
import { useWorkspacePreview, updateConversation, type AgentConfiguration, type Business, type ChatMessage } from "./workspace-preview-store"

const emptyMessages: ChatMessage[] = []

export default function AgentChat({ userId, agent, business, ready = true, hasPaidAccess }: { userId: string; agent: AgentConfiguration; business: Business; ready?: boolean; hasPaidAccess: boolean }) {
    const data = useWorkspacePreview(userId)
    const reduceMotion = useReducedMotion()
    const messages = data?.messages ?? emptyMessages
    const pendingText = data?.pendingText ?? null
    const [input, setInput] = useState("")
    const [draft, setDraft] = useState("")
    const bottom = useRef<HTMLDivElement>(null)
    useEffect(() => {
        if (!pendingText || !ready) return
        let interval: ReturnType<typeof setInterval> | undefined
        const timer = window.setTimeout(() => {
            let length = 0
            interval = setInterval(() => {
                length = reduceMotion ? pendingText.length : Math.min(length + 2, pendingText.length)
                setDraft(pendingText.slice(0, length))
                if (length === pendingText.length) {
                    clearInterval(interval)
                    updateConversation(userId, { role: "agent", text: pendingText }, null)
                    setDraft("")
                }
            }, 24)
        }, 850)
        return () => { clearTimeout(timer); clearInterval(interval) }
    }, [pendingText, reduceMotion, ready, userId])

    useEffect(() => { bottom.current?.scrollIntoView({ block: "nearest", behavior: "instant" }) }, [draft, messages])

    function send(event: FormEvent) {
        event.preventDefault()
        const message = input.trim()
        if (!message || pendingText) return
        setInput("")
        const lower = message.toLowerCase()
        const reply = /^(hi|hello|hey)\b/.test(lower)
            ? `Hello! It’s nice to meet you. What would you like to know about ${business.name}?`
            : /where|location|address/.test(lower) && business.city
                ? `${business.name} is based in ${business.city}. I don’t have a full street address yet, but the team can help with directions.`
                : /can you|what do you|help/.test(lower)
                    ? `I’m here to help with ${agent.capabilities.map(item => item.toLowerCase()).join(", ") || "business questions and customer enquiries"}. What would you like to try?`
                    : `Thanks for asking! I don’t have those details for ${business.name} yet. Add them to my business knowledge so I can give an accurate answer. For now, I can help you explore how our conversation will feel.`
        updateConversation(userId, { role: "user", text: message }, reply)
    }

    return <div className="flex min-h-0 flex-1 flex-col">
                <div role="log" aria-label="Conversation with your agent" aria-live="polite" className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-6 sm:px-7">
                    <p className="mb-7 text-center text-[10px] text-[#aaa]">Only you can see this conversation</p>
                    {messages.map((message, index) => <div key={index} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}><div className={`max-w-[88%] rounded-2xl px-4 py-3 text-[13px] leading-relaxed ${message.role === "user" ? "rounded-br-sm bg-[#fff0e5]" : "rounded-bl-sm bg-[#f6f6f6]"}`}><p className="mb-1 text-[10px] font-medium text-[#aaa]">{message.role === "agent" ? agent.name : "You"}</p><p className="select-text whitespace-pre-wrap">{message.text}</p></div></div>)}
                    {pendingText && ready && <div className="mr-8 w-fit max-w-[88%] rounded-2xl rounded-bl-sm bg-[#f6f6f6] px-4 py-3"><p className="mb-1 text-[10px] font-medium text-[#aaa]">{agent.name}</p>{draft ? <p aria-hidden="true" className="text-[13px] leading-relaxed">{draft}<span className="ml-0.5 inline-block h-3 w-px animate-pulse bg-[#999] motion-reduce:animate-none" /></p> : <div role="status" aria-label={`${agent.name} is typing`} className="flex h-5 items-center gap-1">{[0, 1, 2].map(index => <span key={index} className="size-1.5 animate-bounce rounded-full bg-[#b6b6b6] motion-reduce:animate-none" style={{ animationDelay: `${index * 120}ms` }} />)}</div>}</div>}
                    <div ref={bottom} />
                </div>
                <div className="shrink-0 px-5 pb-5 sm:px-7">
                    <form onSubmit={send} className="flex items-end gap-2 rounded-xl border border-[#e5e5e5] bg-white p-2 shadow-[0_2px_6px_rgba(0,0,0,0.02)] focus-within:border-[#ff9f6d]"><textarea aria-label="Message your agent" rows={1} maxLength={2000} value={input} onChange={event => setInput(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(event) } }} placeholder={`Message ${agent.name}…`} className="max-h-24 min-h-8 min-w-0 flex-1 resize-none select-text bg-transparent px-2 py-1.5 text-xs outline-none" /><button type="submit" aria-label="Send message" disabled={!input.trim() || Boolean(pendingText)} className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#ff7633] text-white disabled:cursor-default disabled:opacity-35"><IconArrowUp size={16} /></button></form>
                    <ActivateAgentButton agentName={agent.name} hasPaidAccess={hasPaidAccess} className="mt-4 h-10 w-full rounded-[10px]! text-xs" />
                </div>
    </div>
}
