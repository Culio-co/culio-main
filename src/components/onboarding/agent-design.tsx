"use client"

import { useState } from "react"
import { IconCheck } from "@tabler/icons-react"
import { industryFor } from "./industry-design"
import { Button } from "@/components/ui/button"
import { agentPreviewStyles } from "@/lib/agent-preview"
import type { AgentConfiguration } from "./agent-workspace"

const field = "block rounded-xl border border-[#e9e9e9] bg-white px-3 py-2 text-xs focus-within:border-[#ff7633]"
const input = "mt-1 w-full select-text bg-transparent text-sm outline-none placeholder:text-[#aaa]"

export default function AgentDesign({ category, creating, onCreate }: { category: string; creating: boolean; onCreate: (agent: AgentConfiguration) => void }) {
    const industry = industryFor(category)
    const [selected, setSelected] = useState<string[]>([])
    const [agentName, setAgentName] = useState("Culio")
    const [style, setStyle] = useState<(typeof agentPreviewStyles)[number]>(agentPreviewStyles[0])
    const capabilities = selected.filter(title => industry.capabilities.some(([name]) => title === name))

    return <fieldset disabled={creating} className="mt-6 space-y-5">
        <div className="space-y-2" role="group" aria-label="Agent capabilities">
            {industry.capabilities.map(([title, description]) => <button key={title} type="button" aria-pressed={capabilities.includes(title)} onClick={() => setSelected(items => items.includes(title) ? items.filter(item => item !== title) : [...items, title])} className={`flex w-full cursor-pointer items-start justify-between gap-3 rounded-[10px] border p-3 text-left transition-colors ${capabilities.includes(title) ? "border-[#ff7633] bg-[#fff9f5]" : "border-[#e9e9e9] bg-white hover:bg-[#fafafa]"}`}><span><span className="block text-xs font-medium">{title}</span><span className="mt-1 block text-[11px] leading-relaxed text-[#999]">{description}</span></span>{capabilities.includes(title) && <IconCheck size={15} className="shrink-0 text-[#ff7633]" />}</button>)}
        </div>
        <label className={field}>Agent name<input value={agentName} maxLength={60} onChange={event => setAgentName(event.target.value)} placeholder="Give your agent a name" className={input} /></label>
        <fieldset><legend className="mb-2 text-xs">Communication style</legend><div className="flex flex-wrap gap-1.5">{agentPreviewStyles.map(item => <button key={item} type="button" aria-pressed={style === item} onClick={() => setStyle(item)} className={`cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] ${style === item ? "border-[#ff7633] bg-[#fff8f4]" : "border-[#e9e9e9] text-[#888]"}`}>{item}</button>)}</div></fieldset>
        <Button type="button" variant="bevel" loading={creating} aria-busy={creating} aria-label={creating ? "Creating agent" : "Create agent"} disabled={creating || !agentName.trim() || !capabilities.length} onClick={() => onCreate({ name: agentName.trim(), style, capabilities })} className="h-9 w-full rounded-[8px]! text-xs">Create agent</Button>
    </fieldset>
}
