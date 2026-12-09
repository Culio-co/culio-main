"use client"

import { api } from "../../../../convex/_generated/api"
import type { Id } from "../../../../convex/_generated/dataModel"
import { selectClassName, useWorkspaceQuery } from "@/components/dashboard/kit"
import { cn } from "@/lib/utils"

/** Spec §5.10 SegmentPicker: active segments with their contact counts. */
export function SegmentPicker({ id = "segment-picker", value, onChange, disabled }: {
    id?: string; value: Id<"segments"> | null; onChange: (segmentId: Id<"segments"> | null) => void; disabled?: boolean
}) {
    const segments = useWorkspaceQuery(api.segments.queries.listForPicker, {})
    return (
        <select id={id} className={cn(selectClassName, "h-9 w-full")} disabled={disabled || !segments} value={value ?? ""} onChange={event => onChange((event.target.value || null) as Id<"segments"> | null)}>
            <option value="">{segments === undefined ? "Loading segments…" : "Choose a segment"}</option>
            {segments?.map(segment => (
                <option key={segment._id} value={segment._id}>
                    {segment.name} · {segment.countStatus === "fresh" ? `${segment.contactCount} contacts` : "counting…"}
                </option>
            ))}
        </select>
    )
}
