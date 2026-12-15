"use client"

import { IconBrandGoogle, IconBrandInstagram, IconBrandWhatsapp, IconCode, IconMessage, IconQrcode } from "@tabler/icons-react"
import type { ReactNode } from "react"
import { api } from "../../../../convex/_generated/api"
import { ButtonSkeleton, EmptyState, LineSkeleton, PageBody, PageHeader, RelativeTime, StatusBadge, SystemBanner, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Skeleton } from "@/components/ui/skeleton"
import { LinkButton } from "@/components/dashboard/messaging/form"
import { cn } from "@/lib/utils"

type Channel = NonNullable<ReturnType<typeof useChannels>>[number]
function useChannels() {
    return useWorkspaceQuery(api.channels.queries.list, {})
}

function ChannelCard({ icon, tint, title, body, status, meta, children }: { icon: ReactNode; tint: string; title: string; body: ReactNode; status?: ReactNode; meta?: ReactNode; children: ReactNode }) {
    return (
        <section className="flex min-w-0 flex-col rounded-xl border border-edge bg-card">
            <div className="flex flex-1 flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                    <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-lg text-white [&>svg]:size-4.5", tint)}>{icon}</span>
                    {status}
                </div>
                <div>
                    <h3 className="text-sm font-medium">{title}</h3>
                    <div className="mt-1 grid gap-0.5 text-sm text-muted-foreground">{body}</div>
                </div>
            </div>
            <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-t border-edge px-4 py-2">
                <span className="text-xs text-muted-foreground">{meta}</span>
                <div className="flex flex-wrap gap-2">{children}</div>
            </div>
        </section>
    )
}

function GroupLabel({ id, children }: { id: string; children: ReactNode }) {
    return <h2 id={id} className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{children}</h2>
}

function channelStatus(channel: Channel | undefined) {
    if (!channel) return <StatusBadge status="not_started" />
    return <span className="flex items-center gap-1">{channel.demo && <StatusBadge status="demo" />}<StatusBadge status={channel.status} /></span>
}

const DESCRIPTION = "Connect WhatsApp and SMS, and create QR codes and links that bring customers to your chat."
const WHATSAPP_CARD = { icon: <IconBrandWhatsapp aria-hidden />, tint: "bg-green-600", title: "WhatsApp Business" }
const SMS_CARD = { icon: <IconMessage aria-hidden />, tint: "bg-sky-500", title: "SMS" }
type LinkKind = "qr" | "website_widget" | "instagram" | "google_business"
const LINK_KINDS: LinkKind[] = ["qr", "website_widget", "instagram", "google_business"]
const LINK_CARDS: Record<LinkKind, { icon: ReactNode; tint: string; title: string; body: string }> = {
    qr: { icon: <IconQrcode aria-hidden />, tint: "bg-orange-500", title: "QR codes", body: "Print a code for your counter, menu or flyers. Scans open a chat with a ready-to-send message." },
    website_widget: { icon: <IconCode aria-hidden />, tint: "bg-indigo-500", title: "Website widget", body: "Add a floating chat button to your website." },
    instagram: { icon: <IconBrandInstagram aria-hidden />, tint: "bg-pink-500", title: "Instagram link", body: "A tracked chat link for your bio and stories." },
    google_business: { icon: <IconBrandGoogle aria-hidden />, tint: "bg-sky-600", title: "Google Business link", body: "A tracked chat link for your Google Business Profile." },
}

/** The real cards and groups; only each channel's status, details and counts are bars. */
function OverviewSkeleton() {
    const status = <Skeleton className="h-5.5 w-20 rounded-md" />
    // The name line, then the activity line, which wraps onto a second line in a three-column grid.
    const details = <><LineSkeleton bar="w-44" /><LineSkeleton bar="w-full" /><LineSkeleton bar="w-20" /></>
    return (
        <PageBody>
            <PageHeader title="Channels" description={DESCRIPTION} />
            <section aria-labelledby="channels-messaging" className="grid gap-2.5">
                <GroupLabel id="channels-messaging">Messaging</GroupLabel>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {[WHATSAPP_CARD, SMS_CARD].map(card => (
                        <ChannelCard key={card.title} {...card} status={status} body={details}><ButtonSkeleton size="sm" className="w-20" /></ChannelCard>
                    ))}
                </div>
            </section>
            <section aria-labelledby="channels-capture" className="grid gap-2.5">
                <GroupLabel id="channels-capture">QR codes and links</GroupLabel>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {LINK_KINDS.map(kind => (
                        <ChannelCard key={kind} {...LINK_CARDS[kind]} meta={<LineSkeleton bar="w-20" />}>
                            <LinkButton variant="outline" size="sm" href={`/dashboard/channels/qr?new=1&kind=${kind}`}>Create</LinkButton>
                        </ChannelCard>
                    ))}
                </div>
            </section>
            <span role="status" className="sr-only">Loading channels…</span>
        </PageBody>
    )
}

/** Spec §7.9 Channels overview: one card per channel and capture surface. */
export function ChannelsOverview() {
    const channels = useChannels()
    const overview = useWorkspaceQuery(api.channels.queries.overview, {})
    if (!channels || !overview) return <OverviewSkeleton />
    const primary = (type: "whatsapp" | "sms") => channels.find(c => c.type === type && c.isDefault) ?? channels.find(c => c.type === type)
    const whatsapp = primary("whatsapp")
    const sms = primary("sms")
    const onlyDemo = channels.length > 0 && channels.every(channel => channel.demo)
    const linkCard = (kind: LinkKind) => (
        <ChannelCard key={kind} {...LINK_CARDS[kind]} meta={`${overview.links[kind]} active ${overview.links[kind] === 1 ? "link" : "links"}`}>
            <LinkButton variant="outline" size="sm" href={`/dashboard/channels/qr?new=1&kind=${kind}`}>Create</LinkButton>
            {overview.links[kind] > 0 && <LinkButton variant="ghost" size="sm" href="/dashboard/channels/qr">Manage</LinkButton>}
        </ChannelCard>
    )
    return (
        <PageBody>
            <PageHeader title="Channels" description={DESCRIPTION} />
            {onlyDemo && <SystemBanner>You are using the demo channel. Connect WhatsApp to message real customers.</SystemBanner>}
            {channels.length === 0 && (
                <EmptyState icon={<IconMessage aria-hidden />} title="No channels yet" body="Start with the demo channel to try Culio, then connect WhatsApp or SMS when you're ready."
                    actions={<LinkButton href="/dashboard/channels/whatsapp">Set up a channel</LinkButton>} />
            )}
            <section aria-labelledby="channels-messaging" className="grid gap-2.5">
                <GroupLabel id="channels-messaging">Messaging</GroupLabel>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    <ChannelCard {...WHATSAPP_CARD} status={channelStatus(whatsapp)}
                        body={whatsapp ? <>
                            <p>{whatsapp.displayName}{whatsapp.phoneNumber ? ` · ${whatsapp.phoneNumber}` : ""}</p>
                            <p>{whatsapp.lastActivityAt ? <>Last activity <RelativeTime at={whatsapp.lastActivityAt} /></> : "No activity yet"} · {overview.periodWhatsappMessages} live messages this month</p>
                        </> : "Reply to enquiries and send campaigns on WhatsApp."}>
                        <LinkButton variant={whatsapp?.status === "connected" ? "outline" : "default"} size="sm" href="/dashboard/channels/whatsapp">
                            {!whatsapp ? "Connect" : whatsapp.status === "connected" ? "Manage" : "Reconnect"}
                        </LinkButton>
                    </ChannelCard>
                    <ChannelCard {...SMS_CARD} status={channelStatus(sms)}
                        body={sms ? <>
                            <p>{sms.senderId ?? sms.displayName}{sms.capabilities.twoWay ? "" : " · one-way"}</p>
                            <p>{overview.smsCredits} SMS credits available · {overview.periodSmsSegments} live segments this month</p>
                        </> : "Reach customers without WhatsApp, and send reminders that arrive without data."}>
                        <LinkButton variant={sms?.status === "connected" ? "outline" : "default"} size="sm" href="/dashboard/channels/sms">
                            {!sms ? "Connect" : sms.status === "connected" ? "Manage" : "Reconnect"}
                        </LinkButton>
                    </ChannelCard>
                </div>
            </section>
            <section aria-labelledby="channels-capture" className="grid gap-2.5">
                <GroupLabel id="channels-capture">QR codes and links</GroupLabel>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {LINK_KINDS.map(linkCard)}
                </div>
            </section>
        </PageBody>
    )
}
