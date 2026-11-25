"use client"

import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { useWorkspaceQuery } from "@/components/dashboard/kit"
import { selectClass } from "@/components/dashboard/messaging/form"
import { STATUS_LABELS } from "./labels"

export type TemplatePickerProps = {
    id?: string
    channel: "whatsapp" | "sms"
    value: Id<"templates"> | null
    onChange: (templateId: Id<"templates"> | null) => void
    approvedOnly?: boolean
    disabled?: boolean
}

/** Spec §5.10 TemplatePicker: templates usable on a channel. Rejected and archived ones never appear with `approvedOnly`. */
export function TemplatePicker({ id = "template-picker", channel, value, onChange, approvedOnly, disabled }: TemplatePickerProps) {
    const templates = useWorkspaceQuery(api.templates.queries.listForPicker, { channel, approvedOnly })
    return (
        <select id={id} className={selectClass} disabled={disabled || !templates} value={value ?? ""} onChange={event => onChange((event.target.value || null) as Id<"templates"> | null)}>
            <option value="">{templates === undefined ? "Loading templates…" : "No template"}</option>
            {templates?.map(template => (
                <option key={template._id} value={template._id}>
                    {template.name}{template.status === "approved" ? "" : ` (${STATUS_LABELS[template.status] ?? template.status})`}
                </option>
            ))}
        </select>
    )
}
