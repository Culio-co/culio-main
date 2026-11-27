"use client"

import { cn } from "@/lib/utils"
import { useState } from "react"
import { IconX } from "@tabler/icons-react"
import AgentChat from "./agent-chat"
import type { AgentConfiguration, Business } from "./workspace-preview-store"
export type { AgentConfiguration } from "./workspace-preview-store"

export default function AgentWorkspace({
    userId,
    agent,
    business,
    ready,
}: {
    userId: string
    agent: AgentConfiguration
    business: Business
    ready: boolean
}) {
    const [showDetails, setShowDetails] = useState(false)
    return (
        <div className="relative flex h-full min-h-0 w-full overflow-hidden bg-card">
            <aside
                aria-label="Business information"
                className={cn(
                    showDetails
                        ? "absolute inset-y-0 left-0 z-20 flex w-[250px] shadow-xl"
                        : "hidden w-[250px]",
                    "shrink-0 flex-col overflow-y-auto border-r border-border bg-surface p-6 md:static md:flex md:shadow-none",
                )}
            >
                <div className="flex items-start justify-between gap-2">
                    <div>
                        <p className="text-[10px] text-muted-foreground">Your business</p>
                        <h2 className="mt-2 text-base font-medium">{business.name}</h2>
                    </div>
                    <button
                        type="button"
                        aria-label="Close business information"
                        onClick={() => setShowDetails(false)}
                        className="md:hidden"
                    >
                        <IconX size={16} />
                    </button>
                </div>
                <div className="mt-6 border-t border-border pt-5">
                    <dl className="space-y-2 text-[11px] leading-relaxed">
                        <div>
                            <dt className="text-muted-foreground">Category</dt>
                            <dd>{business.category || "Not added"}</dd>
                        </div>
                        {business.subcategory && (
                            <div>
                                <dt className="text-muted-foreground">Subcategory</dt>
                                <dd>{business.subcategory}</dd>
                            </div>
                        )}
                        <div>
                            <dt className="text-muted-foreground">Location</dt>
                            <dd>
                                {[business.city, business.country].filter(Boolean).join(", ") ||
                                    "Not added"}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-muted-foreground">Branches</dt>
                            <dd>{business.branches}</dd>
                        </div>
                        {business.phone && (
                            <div>
                                <dt className="text-muted-foreground">Phone</dt>
                                <dd className="break-all">{business.phone}</dd>
                            </div>
                        )}
                        {business.website && (
                            <div>
                                <dt className="text-muted-foreground">Website</dt>
                                <dd className="break-all">{business.website}</dd>
                            </div>
                        )}
                    </dl>
                </div>
                {business.socials && Object.values(business.socials).some(Boolean) && (
                    <div className="mt-5 border-t border-border pt-4">
                        <p className="mb-2 text-[10px] text-muted-foreground">
                            Social profiles
                        </p>
                        {Object.entries(business.socials)
                            .filter(([, value]) => value)
                            .map(([platform, value]) => (
                                <p key={platform} className="mb-3 text-[11px] break-all">
                                    <span className="mb-1 block text-muted-foreground">
                                        {platform}
                                    </span>
                                    {value}
                                </p>
                            ))}
                    </div>
                )}
                <p className="mt-auto pt-6 text-[10px] leading-relaxed text-muted-foreground">
                    These details help shape your agent’s answers.
                </p>
            </aside>
            <section
                aria-label="Chat with your agent"
                className="flex min-h-0 min-w-0 flex-1 flex-col"
            >
                <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-7">
                    <div>
                        <button
                            type="button"
                            onClick={() => setShowDetails(true)}
                            className="mb-1 text-[10px] text-muted-foreground md:hidden"
                        >
                            Business information
                        </button>
                        <p className="text-[10px] text-muted-foreground">Your agent</p>
                        <h2 className="mt-1 text-sm font-medium">{agent.name}</h2>
                        <p className="mt-1 text-[10px] text-muted-foreground">{agent.style}</p>
                    </div>
                </header>
                <AgentChat userId={userId} agent={agent} ready={ready} hasPaidAccess={false} />
            </section>
        </div>
    )
}
