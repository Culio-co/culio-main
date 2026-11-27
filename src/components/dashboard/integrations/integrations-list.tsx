"use client"

import { useMutation } from "convex/react"
import { api } from "../../../../convex/_generated/api"
import { PageBody, PageHeader, RelativeTime, StatusBadge, useRunAction, useUpgradeGate, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { LinkButton } from "@/components/dashboard/messaging/form"
import { deepLinks } from "@/lib/dashboard/deep-links"

const PLAN_LABEL: Record<string, string> = { integrations: "Pro plan", api_webhooks: "Pro plan", qr_capture: "Growth plan" }

/** Spec §7.10 integration cards: status, benefit, setup CTA and a plan badge when gated. */
export function IntegrationsList() {
    const run = useRunAction()
    const upgrade = useUpgradeGate()
    const { businessId, can } = useWorkspace()
    const cards = useWorkspaceQuery(api.integrations.queries.cards, {})
    const notifyMe = useMutation(api.integrations.mutations.notifyMe)
    const manage = can("integrations.manage")

    return (
        <PageBody>
            <PageHeader title="Integrations" description="Bring leads in from everywhere your customers find you, and send Culio events to your other tools." />
            {!cards ? <Skeleton className="h-96" /> : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {cards.map(card => {
                        const href = card.key === "csv_import" ? deepLinks.importContacts : `/dashboard/integrations/${card.key}`
                        return (
                            <section key={card.key} className="flex flex-col gap-3 rounded-xl border bg-card p-5" aria-labelledby={`card-${card.key}`}>
                                <div className="flex items-start justify-between gap-2">
                                    <h2 id={`card-${card.key}`} className="font-semibold">{card.name}</h2>
                                    {card.comingSoon ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs">Coming soon</span>
                                        : card.locked ? <span className="rounded-full border px-2 py-0.5 text-xs">{PLAN_LABEL[card.feature ?? ""] ?? "Upgrade"}</span>
                                            : card.key !== "csv_import" && card.key !== "meta_ads" ? <StatusBadge status={card.status} /> : null}
                                </div>
                                <p className="flex-1 text-sm text-muted-foreground">{card.benefit}</p>
                                {(card.detail || card.lastActivityAt) && (
                                    <p className="text-xs text-muted-foreground">{card.detail}{card.detail && card.lastActivityAt ? " · " : ""}{card.lastActivityAt ? <>last lead <RelativeTime at={card.lastActivityAt} /></> : null}</p>
                                )}
                                <div>
                                    {card.comingSoon ? (
                                        <Button variant="outline" size="sm" onClick={() => run(() => notifyMe({ businessId, key: card.key, interested: !card.interested }))}>
                                            {card.interested ? "We'll let you know" : "Notify me"}
                                        </Button>
                                    ) : card.locked ? (
                                        <Button variant="outline" size="sm" onClick={() => upgrade({ message: `${card.name} requires a different plan.` })}>Upgrade</Button>
                                    ) : (
                                        <LinkButton variant={card.status === "connected" ? "outline" : "default"} size="sm" href={href}>
                                            {card.key === "csv_import" ? "Import contacts" : card.status === "connected" || !manage ? "Open" : "Set up"}
                                        </LinkButton>
                                    )}
                                </div>
                            </section>
                        )
                    })}
                </div>
            )}
        </PageBody>
    )
}
