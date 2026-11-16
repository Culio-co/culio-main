"use client"

import { useSyncExternalStore } from "react"

export type AgentConfiguration = { name: string; style: string; capabilities: string[] }
export type Business = { name: string; category: string; subcategory?: string; branches: number; city: string; country: string; phone: string; website: string; socials?: Record<string, string> }
export type ChatMessage = { role: "user" | "agent"; text: string }
export type WorkspacePreview = { agent: AgentConfiguration; business: Business; messages: ChatMessage[]; pendingText: string | null }
const cache = new Map<string, WorkspacePreview | null>()
const key = (userId: string) => `culio:workspace-design:${userId}`

function read(userId: string) {
    if (typeof window === "undefined") return null
    if (!cache.has(userId)) {
        try {
            const data = JSON.parse(sessionStorage.getItem(key(userId)) ?? "null")
            cache.set(userId, data && typeof data.agent?.name === "string" && typeof data.business?.name === "string" && Array.isArray(data.agent.capabilities) && Array.isArray(data.messages) ? data : null)
        } catch { cache.set(userId, null) }
    }
    return cache.get(userId) ?? null
}

export function saveWorkspacePreview(userId: string, data: WorkspacePreview) {
    cache.set(userId, data)
    try { sessionStorage.setItem(key(userId), JSON.stringify(data)) } catch { /* The in-memory preview still works when storage is unavailable. */ }
    window.dispatchEvent(new Event("culio-workspace-design"))
}

export function updateConversation(userId: string, message: ChatMessage, pendingText: string | null) {
    const data = read(userId)
    if (data) saveWorkspacePreview(userId, { ...data, messages: [...data.messages, message], pendingText })
}

function subscribe(callback: () => void) {
    window.addEventListener("culio-workspace-design", callback)
    return () => window.removeEventListener("culio-workspace-design", callback)
}

export function useWorkspacePreview(userId: string) {
    return useSyncExternalStore(subscribe, () => read(userId), () => null)
}
