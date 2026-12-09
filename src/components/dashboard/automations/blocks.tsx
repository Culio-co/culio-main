"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { IconBell, IconBolt, IconBrandWhatsapp, IconChecklist, IconClock, IconGitBranch, IconMessage, IconMessageQuestion, IconPlayerStop, IconTag, IconTrophy, IconUserEdit, IconUserShare } from "@tabler/icons-react"
import type { ComponentType } from "react"
import type { FunctionReturnType } from "convex/server"
import type { Id } from "../../../../convex/_generated/dataModel"
import type { api } from "../../../../convex/_generated/api"
import { BLOCK_LABELS, CONDITION_OPS, TRIGGER_LABELS, TRIGGER_TYPES, UPDATABLE_FIELDS, type BlockType, type GraphNode } from "../../../../convex/automations/graph"
import { smsSegments } from "../../../../convex/lib/sms"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { FormField, selectClass } from "@/components/dashboard/messaging/form"
import { TemplatePicker } from "@/components/dashboard/templates/template-picker"
import { cn } from "@/lib/utils"

export type RuleOptions = FunctionReturnType<typeof api.segments.queries.ruleOptions>
type Config = Record<string, unknown>

export const PALETTE: Array<{ group: string; blocks: BlockType[] }> = [
    { group: "Messages", blocks: ["send_whatsapp", "send_sms", "ask_question"] },
    { group: "Logic", blocks: ["wait", "condition", "stop"] },
    { group: "Actions", blocks: ["tag_contact", "update_contact", "assign_conversation", "create_task", "notify_team", "mark_converted"] },
]

/** Icon and chip colour per block kind, shared by the canvas, the palette and step lists. */
const BLOCK_STYLE: Record<BlockType, { icon: ComponentType<{ className?: string }>; tint: string }> = {
    trigger: { icon: IconBolt, tint: "bg-orange-500" },
    wait: { icon: IconClock, tint: "bg-slate-500" },
    condition: { icon: IconGitBranch, tint: "bg-indigo-500" },
    send_whatsapp: { icon: IconBrandWhatsapp, tint: "bg-green-600" },
    send_sms: { icon: IconMessage, tint: "bg-sky-500" },
    ask_question: { icon: IconMessageQuestion, tint: "bg-sky-600" },
    tag_contact: { icon: IconTag, tint: "bg-amber-500" },
    update_contact: { icon: IconUserEdit, tint: "bg-amber-600" },
    assign_conversation: { icon: IconUserShare, tint: "bg-violet-500" },
    create_task: { icon: IconChecklist, tint: "bg-violet-600" },
    notify_team: { icon: IconBell, tint: "bg-pink-500" },
    mark_converted: { icon: IconTrophy, tint: "bg-green-700" },
    stop: { icon: IconPlayerStop, tint: "bg-red-500" },
}

/** A small coloured icon chip for a block kind. */
export function BlockIcon({ type, className }: { type: string; className?: string }) {
    const style = BLOCK_STYLE[type as BlockType] ?? { icon: IconBolt, tint: "bg-slate-500" }
    const Icon = style.icon
    return (
        <span aria-hidden className={cn("grid size-6 shrink-0 place-items-center rounded-md text-white", style.tint, className)}>
            <Icon className="size-3.5" />
        </span>
    )
}

export const BLOCK_DEFAULTS: Record<BlockType, Config> = {
    trigger: { type: "manual" }, wait: { amount: 1, unit: "days" }, condition: { contextKey: "answer", op: "is_set" },
    send_whatsapp: { body: "" }, send_sms: { body: "" },
    ask_question: { channel: "whatsapp", body: "", saveAs: "answer", expects: "text", timeoutMinutes: 1440 },
    tag_contact: { add: [], remove: [] }, update_contact: { field: "preferredService", fromContext: "answer" },
    assign_conversation: { userId: "auto" }, create_task: { title: "Follow up with {{first_name}}", dueInMinutes: 60, assignee: "conversation_assignee" },
    notify_team: { to: { permission: "inbox.manage" }, message: "" }, mark_converted: { type: "booking" }, stop: {},
}

const FIELD_LABELS: Record<string, string> = {
    firstName: "First name", lastName: "Last name", email: "Email", preferredService: "Preferred service", birthday: "Birthday (MM-DD)",
    lifecycleStage: "Lifecycle stage", leadTemperature: "Lead temperature",
}
const UNIT_LABELS: Record<string, [string, string]> = { minutes: ["minute", "minutes"], hours: ["hour", "hours"], days: ["day", "days"] }
const clip = (text: unknown, length = 60) => {
    const value = String(text ?? "").trim()
    return value.length > length ? `${value.slice(0, length - 1)}…` : value
}

/** One-line summary shown on the canvas and in the mobile step list. */
export function describeBlock(node: GraphNode): string {
    const c = node.config ?? {}
    switch (node.type) {
        case "trigger": {
            const label = TRIGGER_LABELS[c.type as keyof typeof TRIGGER_LABELS] ?? "Trigger"
            if (c.type === "inactivity") return `${label}: ${c.days ?? "?"} days`
            if (c.type === "date_field") return `${label}: ${c.field === "birthday" ? "birthday" : String(c.field ?? "").replace("custom.", "")}${c.offsetDays ? ` ${Number(c.offsetDays) > 0 ? "+" : ""}${c.offsetDays} days` : ""}`
            if (c.type === "inbound_message" && c.firstMessageOnly) return `${label} (first message)`
            return label
        }
        case "wait": {
            if (c.untilTime) return `Wait until ${c.untilTime}`
            const [one, many] = UNIT_LABELS[String(c.unit)] ?? ["", ""]
            return `Wait ${c.amount} ${Number(c.amount) === 1 ? one : many}`
        }
        case "condition": return c.replyContains ? `Reply contains “${clip(c.replyContains, 30)}”` : c.rules ? "Contact matches rules" : `If ${c.contextKey} ${c.op} ${c.value ?? ""}`.trim()
        case "send_whatsapp": return c.templateId ? "Send an approved template" : clip(c.body) || "Write a message"
        case "send_sms": return clip(c.body) || "Write an SMS"
        case "ask_question": return clip(c.body) || "Write a question"
        case "tag_contact": return `Add ${(c.add as unknown[] | undefined)?.length ?? 0}, remove ${(c.remove as unknown[] | undefined)?.length ?? 0} tags`
        case "update_contact": return `Set ${FIELD_LABELS[String(c.field)] ?? String(c.field ?? "").replace("custom.", "")}`
        case "assign_conversation": return c.userId === "auto" ? "Assign automatically" : "Assign to a team member"
        case "create_task": return clip(c.title)
        case "notify_team": return clip(c.message) || "Write the notification"
        case "mark_converted": return `Mark as ${c.type}`
        default: return BLOCK_LABELS[node.type as BlockType] ?? node.type
    }
}

/** Settings form for the selected block. Every change calls `onChange` with the full new config. */
export function BlockSettings({ node, options, disabled, onChange }: { node: GraphNode; options?: RuleOptions; disabled: boolean; onChange: (config: Config) => void }) {
    const c = node.config ?? {}
    const set = (patch: Config) => onChange({ ...c, ...patch })
    const id = (name: string) => `${node.id}-${name}`
    const text = (name: string, label: string, props: { multiline?: boolean; hint?: string; placeholder?: string } = {}) => (
        <FormField id={id(name)} label={label} hint={props.hint}>
            {props.multiline
                ? <Textarea id={id(name)} rows={4} value={String(c[name] ?? "")} disabled={disabled} placeholder={props.placeholder} onChange={event => set({ [name]: event.target.value })} />
                : <Input id={id(name)} value={String(c[name] ?? "")} disabled={disabled} placeholder={props.placeholder} onChange={event => set({ [name]: event.target.value })} />}
        </FormField>
    )
    const number = (name: string, label: string, min = 0) => (
        <FormField id={id(name)} label={label}>
            <Input id={id(name)} type="number" min={min} value={c[name] === undefined ? "" : String(c[name])} disabled={disabled} onChange={event => set({ [name]: event.target.value === "" ? undefined : Number(event.target.value) })} />
        </FormField>
    )
    const select = (name: string, label: string, choices: Array<[string, string]>, value = String(c[name] ?? "")) => (
        <FormField id={id(name)} label={label}>
            <select id={id(name)} className={selectClass} value={value} disabled={disabled} onChange={event => set({ [name]: event.target.value || undefined })}>
                {choices.map(([key, labelText]) => <option key={key} value={key}>{labelText}</option>)}
            </select>
        </FormField>
    )
    const members: Array<[string, string]> = (options?.members ?? []).map(member => [member.userId, member.name])
    const tagChecks = (name: "add" | "remove", label: string) => (
        <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">{label}</legend>
            {(options?.tags ?? []).length === 0 && <p className="text-xs text-muted-foreground">No tags yet.</p>}
            {(options?.tags ?? []).map(tag => {
                const list = ((c[name] ?? []) as string[])
                return (
                    <label key={tag._id} className="flex items-center gap-2 rounded-lg border border-edge bg-card px-2.5 py-2 text-sm has-[[data-checked]]:border-primary/40 has-[[data-checked]]:bg-primary/5">
                        <Checkbox disabled={disabled} checked={list.includes(tag._id)} onCheckedChange={checked => set({ [name]: checked ? [...list, tag._id] : list.filter(item => item !== tag._id) })} />{tag.name}
                    </label>
                )
            })}
        </fieldset>
    )

    switch (node.type) {
        case "trigger": {
            const type = String(c.type ?? "manual")
            const dateFields: Array<[string, string]> = [["birthday", "Birthday"], ...(options?.customFields ?? []).filter(field => field.type === "date").map(field => [`custom.${field.key}`, field.label] as [string, string])]
            return (
                <div className="grid gap-3">
                    <FormField id={id("type")} label="Starts when">
                        <select id={id("type")} className={selectClass} value={type} disabled={disabled} onChange={event => onChange({ type: event.target.value })}>
                            {TRIGGER_TYPES.map(value => <option key={value} value={value}>{TRIGGER_LABELS[value]}</option>)}
                        </select>
                    </FormField>
                    {type === "inbound_message" && <>
                        {select("channel", "Channel", [["", "Any channel"], ["whatsapp", "WhatsApp"], ["sms", "SMS"]])}
                        <label className="flex items-center gap-2 rounded-lg border border-edge bg-card px-2.5 py-2 text-sm"><Checkbox disabled={disabled} checked={!!c.firstMessageOnly} onCheckedChange={checked => set({ firstMessageOnly: checked })} />Only a customer&apos;s first message</label>
                        {text("keywordContains", "Only when the message contains (optional)")}
                    </>}
                    {type === "capture_link" && select("kind", "Link type", [["", "Any QR code or link"], ["qr", "QR codes"], ["whatsapp_link", "Chat links"], ["website_widget", "Website widget"], ["instagram", "Instagram"], ["google_business", "Google Business"]])}
                    {type === "tag_added" && select("tagId", "Tag", [["", "Choose a tag"], ...(options?.tags ?? []).map(tag => [tag._id, tag.name] as [string, string])])}
                    {type === "inactivity" && <>{number("days", "Days without activity", 1)}{select("basis", "Measured from", [["lastInteractionAt", "Last interaction"], ["lastVisitAt", "Last visit"]], String(c.basis ?? "lastInteractionAt"))}</>}
                    {type === "date_field" && <>{select("field", "Date", [["", "Choose a date"], ...dateFields])}{number("offsetDays", "Days before (−) or after (+)", -365)}<p className="text-xs text-muted-foreground">Runs start at 08:00 in your time zone.</p></>}
                    {type === "conversion_recorded" && select("conversionType", "Conversion type", [["", "Any"], ["booking", "Booking"], ["quote", "Quote"], ["sale", "Sale"], ["visit", "Visit"], ["other", "Other"]])}
                    {type === "campaign_reply" && select("campaignId", "Campaign", [["", "Any campaign"], ...(options?.campaigns ?? []).map(campaign => [campaign._id, campaign.name] as [string, string])])}
                </div>
            )
        }
        case "wait": {
            const mode = c.untilTime ? "time" : "duration"
            return (
                <div className="grid gap-3">
                    <FormField id={id("mode")} label="Wait">
                        <select id={id("mode")} className={selectClass} value={mode} disabled={disabled} onChange={event => onChange(event.target.value === "time" ? { untilTime: "09:00" } : { amount: 1, unit: "days" })}>
                            <option value="duration">For a length of time</option><option value="time">Until a time of day</option>
                        </select>
                    </FormField>
                    {mode === "time" ? (
                        <FormField id={id("until")} label="Until"><Input id={id("until")} type="time" value={String(c.untilTime)} disabled={disabled} onChange={event => set({ untilTime: event.target.value })} /></FormField>
                    ) : <>{number("amount", "Amount", 1)}{select("unit", "Unit", [["minutes", "Minutes"], ["hours", "Hours"], ["days", "Days"]])}</>}
                </div>
            )
        }
        case "condition": {
            const mode = c.rules ? "rules" : c.replyContains !== undefined ? "reply" : "answer"
            return (
                <div className="grid gap-3">
                    <FormField id={id("mode")} label="Check">
                        <select id={id("mode")} className={selectClass} value={mode} disabled={disabled || mode === "rules"} onChange={event => onChange(event.target.value === "reply" ? { replyContains: "" } : { contextKey: "answer", op: "is_set" })}>
                            <option value="answer">A saved answer</option><option value="reply">The customer&apos;s last reply</option>{mode === "rules" && <option value="rules">Contact matches rules</option>}
                        </select>
                    </FormField>
                    {mode === "reply" && text("replyContains", "Reply contains")}
                    {mode === "answer" && <>
                        {text("contextKey", "Saved answer name", { hint: "The “save answer as” name of a question." })}
                        {select("op", "Condition", CONDITION_OPS.map(op => [op, { equals: "is", contains: "contains", is_set: "was answered", gte: "is at least", lte: "is at most" }[op] ?? op]))}
                        {c.op !== "is_set" && text("value", "Value")}
                    </>}
                    {mode === "rules" && <p className="text-xs text-muted-foreground">This condition uses segment rules and can be edited by recreating it.</p>}
                    <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">Connect the “yes” and “no” branches.</p>
                </div>
            )
        }
        case "send_whatsapp":
            return (
                <div className="grid gap-3">
                    <FormField id={id("template")} label="Approved template" hint="Needed to message people who haven't written in the last 24 hours.">
                        <TemplatePicker id={id("template")} channel="whatsapp" approvedOnly disabled={disabled} value={(c.templateId as Id<"templates">) ?? null} onChange={templateId => set({ templateId: templateId ?? undefined })} />
                    </FormField>
                    {!c.templateId && text("body", "Or a free-text message", { multiline: true, hint: "Variables like {{first_name}} and saved answers like {{answer}} work here." })}
                </div>
            )
        case "send_sms": {
            const sms = smsSegments(String(c.body ?? ""))
            return <div className="grid gap-2">{text("body", "SMS", { multiline: true })}<p className="text-xs text-muted-foreground">{sms.length} characters · {sms.segments} {sms.segments === 1 ? "segment" : "segments"}</p></div>
        }
        case "ask_question": {
            const choices = Array.isArray(c.choices) ? (c.choices as string[]) : []
            return (
                <div className="grid gap-3">
                    {select("channel", "Channel", [["whatsapp", "WhatsApp"], ["sms", "SMS"]])}
                    {text("body", "Question", { multiline: true })}
                    {text("saveAs", "Save answer as", { hint: "Letters, numbers and underscores. Use it later as {{name}}." })}
                    {select("expects", "Answer type", [["text", "Any reply"], ["choice", "One of these choices"]])}
                    {c.expects === "choice" && (
                        <FormField id={id("choices")} label="Choices (one per line)" hint="Customers can reply with the text or its number. Each choice gets its own branch.">
                            <Textarea id={id("choices")} rows={3} disabled={disabled} value={choices.join("\n")} onChange={event => set({ choices: event.target.value.split("\n").map(item => item.trim()).filter(Boolean).slice(0, 5) })} />
                        </FormField>
                    )}
                    {number("timeoutMinutes", "Wait for a reply (minutes)", 1)}
                </div>
            )
        }
        case "tag_contact": return <div className="grid gap-3">{tagChecks("add", "Add tags")}{tagChecks("remove", "Remove tags")}</div>
        case "update_contact": {
            const fields: Array<[string, string]> = [...UPDATABLE_FIELDS.map(field => [field, FIELD_LABELS[field]] as [string, string]), ...(options?.customFields ?? []).map(field => [`custom.${field.key}`, field.label] as [string, string])]
            const fromAnswer = c.fromContext !== undefined
            return (
                <div className="grid gap-3">
                    {select("field", "Field", fields)}
                    <FormField id={id("source")} label="Set to">
                        <select id={id("source")} className={selectClass} value={fromAnswer ? "answer" : "value"} disabled={disabled} onChange={event => onChange({ field: c.field, ...(event.target.value === "answer" ? { fromContext: "answer" } : { value: "" }) })}>
                            <option value="answer">A saved answer</option><option value="value">A fixed value</option>
                        </select>
                    </FormField>
                    {fromAnswer ? text("fromContext", "Saved answer name") : text("value", "Value")}
                </div>
            )
        }
        case "assign_conversation": return select("userId", "Assign to", [["auto", "Automatically (your auto-assign settings)"], ...members])
        case "create_task": return <div className="grid gap-3">{text("title", "Task")}{number("dueInMinutes", "Due in (minutes)")}{select("assignee", "Assign to", [["conversation_assignee", "The conversation's assignee"], ...members])}</div>
        case "notify_team": {
            const to = (c.to ?? {}) as { userIds?: string[]; permission?: string }
            const value = to.userIds?.[0] ?? ""
            return (
                <div className="grid gap-3">
                    <FormField id={id("to")} label="Notify">
                        <select id={id("to")} className={selectClass} value={value || "inbox"} disabled={disabled} onChange={event => set({ to: event.target.value === "inbox" ? { permission: "inbox.manage" } : { userIds: [event.target.value] } })}>
                            <option value="inbox">Everyone who works the Inbox</option>{members.map(([userId, name]) => <option key={userId} value={userId}>{name}</option>)}
                        </select>
                    </FormField>
                    {text("message", "Message", { multiline: true })}
                </div>
            )
        }
        case "mark_converted": return <div className="grid gap-3">{select("type", "Conversion", [["booking", "Booking"], ["quote", "Quote"], ["sale", "Sale"], ["visit", "Visit"], ["other", "Other"]])}{number("valueMinor", "Value in minor units (optional)")}</div>
        case "stop": return <p className="text-sm text-muted-foreground">The run ends here.</p>
        default: return null
    }
}
