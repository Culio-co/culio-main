"use client"

import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { useWorkspaceQuery } from "@/components/dashboard/kit"
import { selectClass } from "@/components/dashboard/messaging/form"

/** Spec §5.10 SegmentPicker: active segments with their contact counts. */
export function SegmentPicker({ id = "segment-picker", value, onChange, disabled }: {
    id?: string; value: Id<"segments"> | null; onChange: (segmentId: Id<"segments"> | null) => void; disabled?: boolean
}) {
    const segments = useWorkspaceQuery(api.segments.queries.listForPicker, {})
    return (
        <select id={id} className={selectClass} disabled={disabled || !segments} value={value ?? ""} onChange={event => onChange((event.target.value || null) as Id<"segments"> | null)}>
            <option value="">{segments === undefined ? "Loading segments…" : "Choose a segment"}</option>
            {segments?.map(segment => (
                <option key={segment._id} value={segment._id}>
                    {segment.name} · {segment.countStatus === "fresh" ? `${segment.contactCount} contacts` : "counting…"}
                </option>
            ))}
        </select>
    )
}
