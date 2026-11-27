"use client"

import { useSyncExternalStore } from "react"
import type { AgentPreviewMessage } from "@/lib/agent-preview"

export type AgentConfiguration = { name: string; style: string; capabilities: string[] }
export type Business = {
    name: string
    category: string
    subcategory?: string
    branches: number
    city: string
    country: string
    phone: string
    website: string
    socials?: Record<string, string>
}
export type WorkspacePreview = {
    agent: AgentConfiguration
    business: Business
    messages: AgentPreviewMessage[]
}
const cache = new Map<string, WorkspacePreview | null>()
const key = (userId: string) => `culio:workspace-design:${userId}`

function read(userId: string) {
    if (typeof window === "undefined") return null
    if (!cache.has(userId)) {
        try {
            const data = JSON.parse(sessionStorage.getItem(key(userId)) ?? "null")
            if (
                data &&
                typeof data.agent?.name === "string" &&
                typeof data.business?.name === "string" &&
                Array.isArray(data.agent.capabilities) &&
                Array.isArray(data.messages)
            ) {
                const { agent, business, messages } = data
                cache.set(userId, {
                    agent,
                    business,
                    messages:
                        !messages.length && typeof data.pendingText === "string"
                            ? [{ role: "agent", text: data.pendingText }]
                            : messages,
                })
            } else cache.set(userId, null)
        } catch {
            cache.set(userId, null)
        }
    }
    return cache.get(userId) ?? null
}

export function saveWorkspacePreview(userId: string, data: WorkspacePreview) {
    cache.set(userId, data)
    try {
        sessionStorage.setItem(key(userId), JSON.stringify(data))
    } catch {
        /* The in-memory preview still works when storage is unavailable. */
    }
    window.dispatchEvent(new Event("culio-workspace-design"))
}

export function appendPreviewMessage(
    userId: string,
    preview: WorkspacePreview,
    message: AgentPreviewMessage,
) {
    if (read(userId) !== preview) return null
    const next = { ...preview, messages: [...preview.messages, message] }
    saveWorkspacePreview(userId, next)
    return next
}

function subscribe(callback: () => void) {
    window.addEventListener("culio-workspace-design", callback)
    return () => window.removeEventListener("culio-workspace-design", callback)
}

export function useWorkspacePreview(userId: string) {
    return useSyncExternalStore(
        subscribe,
        () => read(userId),
        () => null,
    )
}
