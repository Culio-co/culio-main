"use client"

import { useState } from "react"
import { industryFor } from "./industry-design"
import { Button } from "@/components/ui/button"
import { agentPreviewStyles } from "@/lib/agent-preview"
import { cn } from "@/lib/utils"
import { BusinessField } from "./business-fields"
import type { AgentConfiguration } from "./workspace-preview-store"

const agentOptionClassName =
    "cursor-pointer rounded-xl border border-border transition-[background-color,border-color,box-shadow] " +
    "motion-reduce:transition-none aria-pressed:border-primary aria-pressed:bg-primary/5 " +
    "aria-pressed:ring-2 aria-pressed:ring-primary/50"

export default function AgentDesign({
    category,
    initialAgent,
    activating,
    onContinue,
}: {
    category: string
    initialAgent?: AgentConfiguration
    activating: boolean
    onContinue: (agent: AgentConfiguration) => void
}) {
    const industry = industryFor(category)
    const [selected, setSelected] = useState(initialAgent?.capabilities ?? [])
    const [agentName, setAgentName] = useState(initialAgent?.name ?? "Culio")
    const [style, setStyle] = useState(
        () => agentPreviewStyles.find(item => item === initialAgent?.style) ?? agentPreviewStyles[0],
    )
    const capabilities = selected.filter((title) =>
        industry.capabilities.some(([name]) => title === name),
    )

    return (
        <fieldset disabled={activating} className="mt-6 space-y-5">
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
                        className={cn(agentOptionClassName, "block w-full bg-card p-3 text-left aria-[pressed=false]:hover:bg-surface")}
                    >
                        <span className="block text-sm md:text-[15px] font-medium">{title}</span>
                        <span className="block -mt-0.5image.png text-sm text-muted-foreground">
                            {description}
                        </span>
                    </button>
                ))}
            </div>
            <hr className="border-dashed border-border" />
            <BusinessField
                label="Agent name"
                value={agentName}
                maxLength={60}
                onChange={event => setAgentName(event.target.value)}
                placeholder="Give your agent a name"
            />
            <fieldset>
                <legend className="mb-2 text-sm font-medium text-foreground">Communication style</legend>
                <div className="flex flex-wrap gap-1.5">
                    {agentPreviewStyles.map((item) => (
                        <button
                            key={item}
                            type="button"
                            aria-pressed={style === item}
                            onClick={() => setStyle(item)}
                            className={cn(agentOptionClassName, "px-3 py-1.5 text-sm text-muted-foreground aria-pressed:text-foreground")}
                        >
                            {item}
                        </button>
                    ))}
                </div>
            </fieldset>
            <Button
                type="button"
                loading={activating}
                aria-busy={activating}
                aria-label={activating ? "Opening activation" : "Continue to activation"}
                disabled={activating || !agentName.trim() || !capabilities.length}
                onClick={() => onContinue({ name: agentName.trim(), style, capabilities })}
                className="w-full"
            >
                Continue to activation
            </Button>
        </fieldset>
    )
}
