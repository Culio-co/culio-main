"use client"

import { useState } from "react"
import { IconCheck } from "@tabler/icons-react"
import { industryFor } from "./industry-design"
import { Button } from "@/components/ui/button"
import { agentPreviewStyles } from "@/lib/agent-preview"
import type { AgentConfiguration } from "./agent-workspace"

export default function AgentDesign({
    category,
    creating,
    onCreate,
}: {
    category: string
    creating: boolean
    onCreate: (agent: AgentConfiguration) => void
}) {
    const industry = industryFor(category)
    const [selected, setSelected] = useState<string[]>([])
    const [agentName, setAgentName] = useState("Culio")
    const [style, setStyle] = useState<(typeof agentPreviewStyles)[number]>(
        agentPreviewStyles[0],
    )
    const capabilities = selected.filter((title) =>
        industry.capabilities.some(([name]) => title === name),
    )

    return (
        <fieldset disabled={creating} className="mt-6 space-y-5">
            <div className="space-y-2" role="group" aria-label="Agent capabilities">
                {industry.capabilities.map(([title, description]) => (
                    <button
                        key={title}
                        type="button"
                        aria-pressed={capabilities.includes(title)}
                        onClick={() =>
                            setSelected((items) =>
                                items.includes(title)
                                    ? items.filter((item) => item !== title)
                                    : [...items, title],
                            )
                        }
                        className="flex w-full cursor-pointer items-start justify-between gap-3 rounded-[10px] border
                                   border-border bg-card p-3 text-left transition-colors
                                   aria-pressed:border-primary aria-pressed:bg-primary/5
                                   aria-[pressed=false]:hover:bg-surface"
                    >
                        <span>
                            <span className="block text-xs font-medium">{title}</span>
                            <span className="mt-1 block text-[11px] leading-relaxed text-muted-foreground">
                                {description}
                            </span>
                        </span>
                        {capabilities.includes(title) && (
                            <IconCheck size={15} className="shrink-0 text-primary" />
                        )}
                    </button>
                ))}
            </div>
            <label className="block rounded-xl border border-border bg-card px-3 py-2 text-xs focus-within:border-primary">
                Agent name
                <input
                    value={agentName}
                    maxLength={60}
                    onChange={(event) => setAgentName(event.target.value)}
                    placeholder="Give your agent a name"
                    className="mt-1 w-full bg-transparent text-sm outline-none select-text placeholder:text-muted-foreground"
                />
            </label>
            <fieldset>
                <legend className="mb-2 text-xs">Communication style</legend>
                <div className="flex flex-wrap gap-1.5">
                    {agentPreviewStyles.map((item) => (
                        <button
                            key={item}
                            type="button"
                            aria-pressed={style === item}
                            onClick={() => setStyle(item)}
                            className="cursor-pointer rounded-lg border border-border px-2 py-1.5 text-[11px]
                                       text-muted-foreground aria-pressed:border-primary aria-pressed:bg-primary/5
                                       aria-pressed:text-foreground"
                        >
                            {item}
                        </button>
                    ))}
                </div>
            </fieldset>
            <Button
                type="button"
                variant="bevel"
                loading={creating}
                aria-busy={creating}
                aria-label={creating ? "Creating agent" : "Create agent"}
                disabled={creating || !agentName.trim() || !capabilities.length}
                onClick={() => onCreate({ name: agentName.trim(), style, capabilities })}
                className="h-9 w-full rounded-lg! text-xs"
            >
                Create agent
            </Button>
        </fieldset>
    )
}
