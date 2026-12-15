"use client"

import type { ComponentType } from "react"
import { useMutation } from "convex/react"
import { IconAd, IconAddressBook, IconBrandGoogle, IconBrandInstagram, IconBrandStripe, IconBuildingStore, IconCalendar, IconCalendarEvent, IconFileSpreadsheet, IconForms, IconPlugConnected, IconShoppingBag, IconWebhook } from "@tabler/icons-react"
import { api } from "../../../../convex/_generated/api"
import { ButtonSkeleton, LineSkeleton, PageBody, PageHeader, Pill, RelativeTime, StatusBadge, useRunAction, useUpgradeGate, useWorkspace, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { LinkButton } from "@/components/dashboard/messaging/form"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { cn } from "@/lib/utils"

const PLAN_LABEL: Record<string, string> = { integrations: "Pro plan", api_webhooks: "Pro plan", qr_capture: "Growth plan" }

export const INTEGRATION_ICONS: Record<string, { icon: ComponentType<{ className?: string }>; tint: string }> = {
    website_form: { icon: IconForms, tint: "bg-orange-500" },
    instagram: { icon: IconBrandInstagram, tint: "bg-pink-500" },
    google_business: { icon: IconBrandGoogle, tint: "bg-sky-500" },
    meta_ads: { icon: IconAd, tint: "bg-indigo-500" },
    csv_import: { icon: IconFileSpreadsheet, tint: "bg-green-600" },
    zapier_webhook: { icon: IconWebhook, tint: "bg-orange-600" },
    booking: { icon: IconCalendarEvent, tint: "bg-violet-500" },
    pos: { icon: IconBuildingStore, tint: "bg-amber-500" },
    shopify: { icon: IconShoppingBag, tint: "bg-green-600" },
    calendar: { icon: IconCalendar, tint: "bg-sky-600" },
    hubspot: { icon: IconAddressBook, tint: "bg-orange-500" },
    stripe: { icon: IconBrandStripe, tint: "bg-indigo-600" },
}
const LEAD_SOURCES = new Set(["website_form", "instagram", "google_business", "meta_ads", "csv_import"])

/** A coloured icon chip for an integration. */
export function IntegrationIcon({ integrationKey, className }: { integrationKey: string; className?: string }) {
    const style = INTEGRATION_ICONS[integrationKey] ?? { icon: IconPlugConnected, tint: "bg-slate-500" }
    const Icon = style.icon
    return (
        <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-lg text-white", style.tint, className)}>
            <Icon className="size-4.5" />
        </span>
    )
}

/** The three groups as the catalog fills them (5 lead sources, 1 tool, 6 coming soon), with each card's words still to come. */
function ListSkeletonGroups() {
    return (
        <>
            <span role="status" className="sr-only">Loading integrations…</span>
            {([["Lead sources", 5], ["Your tools", 1], ["Coming soon", 6]] as const).map(([label, count]) => (
                <section key={label} aria-hidden className="grid gap-2.5">
                    <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</h2>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {Array.from({ length: count }, (_, index) => (
                            <div key={index} className="flex min-w-0 flex-col rounded-xl border border-edge bg-card">
                                <div className="flex flex-1 flex-col gap-3 p-4">
                                    <div className="flex items-start justify-between gap-2">
                                        <Skeleton className="size-9 shrink-0 rounded-lg" />
                                        {/* Meta ads and CSV import (the last two lead sources) carry no status. */}
                                        {!(label === "Lead sources" && index >= 3) && <Skeleton className="h-5.5 w-20 rounded-md" />}
                                    </div>
                                    <div className="text-sm">
                                        <LineSkeleton className="font-medium" bar={["w-28", "w-24", "w-40"][index % 3]} />
                                        <LineSkeleton className="mt-1" bar={index % 2 ? "w-56" : "w-64"} />
                                    </div>
                                </div>
                                <div className="flex min-h-12 items-center justify-end gap-2 border-t border-edge px-4 py-2">
                                    <ButtonSkeleton size="sm" className="w-20" />
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            ))}
        </>
    )
}

/** Spec §7.10 integration cards: status, benefit, setup CTA and a plan badge when gated. */
export function IntegrationsList() {
    const run = useRunAction()
    const upgrade = useUpgradeGate()
    const { businessId, can } = useWorkspace()
    const cards = useWorkspaceQuery(api.integrations.queries.cards, {})
    const notifyMe = useMutation(api.integrations.mutations.notifyMe)
    const manage = can("integrations.manage")
    const groups = cards ? [
        { label: "Lead sources", items: cards.filter(card => !card.comingSoon && LEAD_SOURCES.has(card.key)) },
        { label: "Your tools", items: cards.filter(card => !card.comingSoon && !LEAD_SOURCES.has(card.key)) },
        { label: "Coming soon", items: cards.filter(card => card.comingSoon) },
    ].filter(group => group.items.length > 0) : []

    return (
        <PageBody>
            <PageHeader title="Integrations" description="Bring leads in from everywhere your customers find you, and send Culio events to your other tools." />
            {!cards ? <ListSkeletonGroups /> : groups.map(group => (
                <section key={group.label} aria-labelledby={`group-${group.label.toLowerCase().replaceAll(" ", "-")}`} className="grid gap-2.5">
                    <h2 id={`group-${group.label.toLowerCase().replaceAll(" ", "-")}`} className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{group.label}</h2>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {group.items.map(card => {
                            const href = card.key === "csv_import" ? deepLinks.importContacts : `/dashboard/integrations/${card.key}`
                            return (
                                <section key={card.key} className="flex min-w-0 flex-col rounded-xl border border-edge bg-card" aria-labelledby={`card-${card.key}`}>
                                    <div className="flex flex-1 flex-col gap-3 p-4">
                                        <div className="flex items-start justify-between gap-2">
                                            <IntegrationIcon integrationKey={card.key} />
                                            {card.comingSoon ? <Pill>Coming soon</Pill>
                                                : card.locked ? <Pill tone="orange">{PLAN_LABEL[card.feature ?? ""] ?? "Upgrade"}</Pill>
                                                    : card.key !== "csv_import" && card.key !== "meta_ads" ? <StatusBadge status={card.status} /> : null}
                                        </div>
                                        <div>
                                            <h3 id={`card-${card.key}`} className="text-sm font-medium">{card.name}</h3>
                                            <p className="mt-1 text-sm text-muted-foreground">{card.benefit}</p>
                                        </div>
                                    </div>
                                    <div className="flex min-h-12 items-center justify-between gap-2 border-t border-edge px-4 py-2">
                                        <p className="min-w-0 text-xs text-muted-foreground">
                                            {card.detail}{card.detail && card.lastActivityAt ? " · " : ""}{card.lastActivityAt ? <>last lead <RelativeTime at={card.lastActivityAt} /></> : null}
                                        </p>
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
                </section>
            ))}
        </PageBody>
    )
}
