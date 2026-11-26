import { z } from "zod"
import { isDayKey } from "../../convex/lib/time"

export const inboxHelperTasks = ["reply", "summary", "extract", "recommend"] as const
export type InboxHelperTask = (typeof inboxHelperTasks)[number]

export const leadDetails = z.strictObject({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  preferredService: z.string().trim().min(1).max(160).optional(),
  leadDate: z.string().refine(isDayKey).optional(),
  leadBudget: z.string().trim().min(1).max(100).optional(),
})
export type LeadDetails = z.infer<typeof leadDetails>

export const recommendation = z.strictObject({
  action: z.enum(["assign", "follow_up", "convert", "template", "none"]),
  reason: z.string().trim().min(1).max(500),
})

const reply = z.string().trim().min(1).max(1200)
const summary = z.string().trim().min(1).max(2400)
const result = z.discriminatedUnion("task", [
  z.object({ task: z.literal("reply"), text: reply }),
  z.object({ task: z.literal("summary"), text: summary }),
  z.object({ task: z.literal("extract"), fields: leadDetails }),
  z.object({ task: z.literal("recommend"), recommendation }),
])
export type InboxHelperResult = z.infer<typeof result>

export const inboxHelperEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("delta"), text: z.string() }),
  z.object({ type: z.literal("done"), result }),
  z.object({ type: z.literal("error"), message: z.string() }),
])
export type InboxHelperEvent = z.infer<typeof inboxHelperEvent>

export function parseInboxHelperResult(task: InboxHelperTask, output: string): InboxHelperResult {
  const text = output.trim()
  if (task === "reply") return { task, text: reply.parse(text) }
  if (task === "summary") return { task, text: summary.parse(text) }

  const json = text.replace(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i, "$1")
  const value: unknown = JSON.parse(json)
  if (task === "extract") return { task, fields: leadDetails.parse(value) }
  return { task, recommendation: recommendation.parse(value) }
}
