import { z } from "zod"
import { fetchAuthMutation, fetchAuthQuery, isAuthenticated } from "@/lib/auth-server"
import { inboxHelperTasks, parseInboxHelperResult, type InboxHelperEvent } from "@/lib/inbox-smart-helper"
import { inboxSmartHelper } from "@/mastra/agents/inbox-smart-helper"
import { api } from "../../../../../../convex/_generated/api"
import type { Id } from "../../../../../../convex/_generated/dataModel"
import { isAppError } from "../../../../../../convex/lib/errors"
import { dayKey } from "../../../../../../convex/lib/time"

export const runtime = "nodejs"
export const maxDuration = 30

const requestLimit = 2048
const outputLimit = 3000
const id = z.string().regex(/^[a-zA-Z0-9]{8,64}$/)
const input = z.strictObject({ businessId: id, conversationId: id, task: z.enum(inboxHelperTasks) })
const taskInstructions = {
  reply: "Write a short, ready-to-edit customer reply in plain text, at most 1,200 characters. Acknowledge the customer’s request and ask for missing details when needed. Omit greetings or signatures if they would repeat the thread.",
  summary: "Summarise the customer’s request, confirmed facts, and any outstanding questions in plain text. Use short bullets when useful. Keep it under 2,400 characters.",
  extract: "Return only a JSON object with optional string keys firstName, lastName, preferredService, leadDate, leadBudget. Omit unknown fields. Only extract information explicitly provided in the conversation for this customer. Use YYYY-MM-DD for an unambiguous requested date, never a past visit date. Preserve the stated currency or budget range without guessing or converting it. Return {} if no fields are supported.",
  recommend: "Return only a JSON object with a short English reason and an action of assign, follow_up, convert, template, or none. Recommend at most one action. Choose convert only for a confirmed outcome and template only when a WhatsApp template is appropriate. Choose none when the conversation does not support an action.",
} as const

const unavailable = "The smart helper couldn’t finish. Try again."
const timedOut = "The smart helper took too long. Try again."

function problem(status: number, error: string, headers?: Record<string, string>) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store", ...headers } })
}

function knownProblem(error: unknown) {
  if (!isAppError(error)) return
  const { code, message, retryAfter } = error.data
  switch (code) {
    case "UNAUTHENTICATED": return problem(401, message)
    case "FORBIDDEN": return problem(403, message)
    case "NOT_FOUND": return problem(404, message)
    case "VALIDATION": return problem(400, message)
    case "CONFLICT": return problem(409, message)
    case "RATE_LIMITED": return problem(429, message, { "Retry-After": String(retryAfter ?? 1) })
  }
}

export async function POST(request: Request) {
  const timeout = AbortSignal.timeout(20_000)
  const disconnect = new AbortController()
  const abortSignal = AbortSignal.any([request.signal, timeout, disconnect.signal])

  try {
    if (!(await isAuthenticated())) return problem(401, "Sign in to use the smart helper.")
    const user = await fetchAuthQuery(api.auth.getCurrentUser)
    if (!user) return problem(401, "Sign in to use the smart helper.")
    if (!user.emailVerified) return problem(403, "Verify your email to use the smart helper.")

    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
      return problem(415, "Send the smart helper request as JSON.")
    if (Number(request.headers.get("content-length")) > requestLimit)
      return problem(413, "This smart helper request is too large.")
    const body = await request.text()
    if (new TextEncoder().encode(body).length > requestLimit)
      return problem(413, "This smart helper request is too large.")
    let payload: unknown
    try { payload = JSON.parse(body) } catch { return problem(400, "This smart helper request could not be read.") }
    const parsed = input.safeParse(payload)
    if (!parsed.success) return problem(400, "Choose a conversation and a smart helper task.")
    if (!process.env.OPENROUTER_API_KEY?.trim())
      return problem(503, "The smart helper is temporarily unavailable.")

    const { task } = parsed.data
    const args = { businessId: parsed.data.businessId as Id<"businesses">, conversationId: parsed.data.conversationId as Id<"conversations"> }
    abortSignal.throwIfAborted()
    const { remaining } = await fetchAuthMutation(api.inbox.mutations.reserveAi, args)
    const context = await fetchAuthQuery(api.inbox.queries.aiContext, args)
    const quotaHeader = { "X-Culio-AI-Remaining": String(remaining) }
    if (context.messages.length === 0)
      return problem(422, "This conversation has no customer-facing text to review.", quotaHeader)

    abortSignal.throwIfAborted()
    const result = await inboxSmartHelper.stream(
      [{ role: "user", content: JSON.stringify({ ...context, today: dayKey(Date.now(), context.timezone) }) }],
      {
        system: taskInstructions[task],
        abortSignal,
        maxSteps: 1,
        maxProcessorRetries: 0,
        modelSettings: { maxOutputTokens: 650, maxRetries: 0 },
        providerOptions: {
          openrouter: { reasoning: { effort: "low", exclude: true }, provider: { data_collection: "deny" } },
        },
      },
    )
    const encoder = new TextEncoder()
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: InboxHelperEvent) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"))
        const reader = result.fullStream.getReader()
        let output = ""
        let complete = false
        try {
          while (true) {
            const { done, value } = await reader.read()
            abortSignal.throwIfAborted()
            if (done) break
            if (value.type === "error") throw value.payload.error
            if (value.type === "finish") complete = value.payload.stepResult.reason === "stop"
            if (value.type === "text-delta") {
              const text = value.payload.text
              output += text
              if (output.length > outputLimit) throw new Error("Smart helper output exceeded limit")
              if (task === "reply" || task === "summary") send({ type: "delta", text })
            }
          }
          if (!complete) throw new Error("Incomplete smart helper response")
          send({ type: "done", result: parseInboxHelperResult(task, output) })
        } catch {
          if (!disconnect.signal.aborted && !request.signal.aborted)
            send({ type: "error", message: timeout.aborted ? timedOut : unavailable })
        } finally {
          if (!disconnect.signal.aborted) controller.close()
          await reader.cancel().catch(() => {})
        }
      },
      cancel() { disconnect.abort() },
    })
    return new Response(stream, {
      headers: { ...quotaHeader, "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform" },
    })
  } catch (error) {
    return knownProblem(error) ?? problem(timeout.aborted ? 504 : 502, timeout.aborted ? timedOut : unavailable)
  }
}
