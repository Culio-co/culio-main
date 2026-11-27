import { z } from "zod"
import { fetchAuthMutation, fetchAuthQuery, isAuthenticated } from "@/lib/auth-server"
import { agentPreviewHistoryLimit, agentPreviewMessageLimit, agentPreviewStyles, type AgentPreviewEvent } from "@/lib/agent-preview"
import { industries, subcategoryMaxLength } from "@/components/onboarding/industry-design"
import { mastra } from "@/mastra"
import { agentPreviewModel } from "@/mastra/agents/agent-preview"
import { api } from "../../../../../convex/_generated/api"

export const runtime = "nodejs"
export const maxDuration = 30

const maxRequestBytes = 128 * 1024
const countryNames = new Intl.DisplayNames(["en"], { type: "region" })
const previewRequest = z.object({
    agent: z.object({
        name: z.string().trim().min(1).max(60),
        style: z.enum(agentPreviewStyles),
        capabilities: z.array(z.string().max(80)).min(1).max(4),
    }),
    category: z.string().max(80),
    subcategory: z.string().trim().max(subcategoryMaxLength).optional(),
    website: z.string().trim().max(500).optional(),
    messages: z.array(z.object({
        role: z.enum(["user", "agent"]),
        text: z.string().trim().min(1).max(agentPreviewMessageLimit),
    })).min(1).max(agentPreviewHistoryLimit).refine(messages => messages.at(-1)?.role === "user"),
})

function problem(status: number, error: string, headers?: HeadersInit) {
    return Response.json({ error }, { status, headers })
}

function normalizeWebsite(website: string | undefined) {
    if (!website) return undefined
    const url = URL.parse(/^https?:\/\//i.test(website) ? website : "https://" + website)
    if (url && /^https?:$/.test(url.protocol) && url.hostname.includes(".") && !url.username && !url.password) return url.href
}

function previewFailure(error: unknown, started: number, timedOut: boolean) {
    console.warn("Agent Preview failed", {
        model: agentPreviewModel,
        durationMs: Date.now() - started,
        timedOut,
        errorType: error instanceof Error ? error.name : typeof error,
    })
    return timedOut
        ? { status: 504, message: "Your agent took too long to reply. Please try again." }
        : { status: 502, message: "Your agent couldn’t reply. Please try again." }
}

export async function POST(request: Request) {
    const started = Date.now()
    const timeout = AbortSignal.timeout(20_000)
    const disconnect = new AbortController()
    const abortSignal = AbortSignal.any([request.signal, timeout, disconnect.signal])

    try {
        if (!(await isAuthenticated())) return problem(401, "Sign in again to continue your preview.")
        const user = await fetchAuthQuery(api.auth.getCurrentUser)
        if (!user?.emailVerified) return problem(403, "Verify your email to use Agent Preview.")

        if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
            return problem(415, "Send the preview message as JSON.")
        }
        if (Number(request.headers.get("content-length")) > maxRequestBytes) {
            return problem(413, "This preview message is too large.")
        }
        const body = await request.text()
        if (new TextEncoder().encode(body).length > maxRequestBytes) {
            return problem(413, "This preview message is too large.")
        }

        let payload: unknown
        try { payload = JSON.parse(body) } catch { return problem(400, "This preview message could not be read.") }
        const parsed = previewRequest.safeParse(payload)
        if (!parsed.success) return problem(400, "Check your agent settings and try again.")
        const { agent, category, subcategory, website, messages } = parsed.data
        const industry = Object.hasOwn(industries, category) ? industries[category] : undefined
        const capabilities = industry?.capabilities.filter(([name]) => agent.capabilities.includes(name))
        if (
            !industry ||
            capabilities?.length !== agent.capabilities.length ||
            (category !== "Other" && subcategory && !industry.subcategories.includes(subcategory))
        ) {
            return problem(400, "Check your agent settings and try again.")
        }

        if (!process.env.OPENROUTER_API_KEY?.trim()) {
            return problem(503, "Agent Preview is unavailable right now. Please try again later.")
        }

        const reservation = await fetchAuthMutation(api.onboarding.reserveAgentPreview)
        switch (reservation.status) {
            case "unauthenticated": return problem(401, "Sign in again to continue your preview.")
            case "unverified": return problem(403, "Verify your email to use Agent Preview.")
            case "missing_business": return problem(409, "Save your business details before trying Agent Preview.")
            case "rate_limited": return problem(
                429,
                "You’ve reached the preview limit. Try again later.",
                { "Retry-After": String(reservation.retryAfter) },
            )
        }

        const { business } = reservation
        const profile = {
            ...business,
            country: countryNames.of(business.country) ?? business.country,
            category,
            subcategory: subcategory || undefined,
            website: normalizeWebsite(website),
            agentName: agent.name,
            style: agent.style,
            capabilities: capabilities.map(([name, description]) => ({ name, description })),
        }
        abortSignal.throwIfAborted()
        const result = await mastra.getAgent("agentPreview").stream(
            messages.map(({ role, text }) => role === "agent"
                ? { role: "assistant" as const, content: text }
                : { role: "user" as const, content: text }),
            {
                system: "Business profile (JSON data):\n" + JSON.stringify(profile),
                abortSignal,
                maxSteps: 1,
                maxProcessorRetries: 0,
                modelSettings: { maxOutputTokens: 600, maxRetries: 0 },
                providerOptions: {
                    openrouter: { reasoning: { effort: "low", exclude: true }, provider: { data_collection: "deny" } },
                },
            },
        )
        const encoder = new TextEncoder()
        const stream = new ReadableStream<Uint8Array>({
            async start(controller) {
                const send = (event: AgentPreviewEvent) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"))
                const reader = result.fullStream.getReader()
                let reply = ""
                let completed = false

                try {
                    while (true) {
                        const { done, value: chunk } = await reader.read()
                        abortSignal.throwIfAborted()
                        if (done) break

                        if (chunk.type === "error") throw chunk.payload.error
                        if (chunk.type === "finish") {
                            const reason = chunk.payload.stepResult.reason
                            completed = reason === "stop" || reason === "length"
                        }
                        if (chunk.type === "text-delta") {
                            const text = (reply ? chunk.payload.text : chunk.payload.text.trimStart())
                                .slice(0, agentPreviewMessageLimit - reply.length)
                            if (text) {
                                reply += text
                                send({ type: "delta", text })
                            }
                        }
                    }

                    if (!completed || !reply.trim()) throw new Error("Incomplete preview reply")
                    const usage = await result.usage
                    abortSignal.throwIfAborted()
                    console.info("Agent Preview reply", {
                        model: agentPreviewModel,
                        durationMs: Date.now() - started,
                        inputTokens: usage?.inputTokens,
                        outputTokens: usage?.outputTokens,
                    })
                    send({ type: "done" })
                } catch (error) {
                    if (!disconnect.signal.aborted && !request.signal.aborted) {
                        const failure = previewFailure(error, started, timeout.aborted)
                        send({ type: "error", message: failure.message })
                    }
                } finally {
                    if (!disconnect.signal.aborted) controller.close()
                    await reader.cancel().catch(() => {})
                }
            },
            cancel() { disconnect.abort() },
        })
        return new Response(stream, {
            headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform" },
        })
    } catch (error) {
        const failure = previewFailure(error, started, timeout.aborted)
        return problem(failure.status, failure.message)
    }
}
