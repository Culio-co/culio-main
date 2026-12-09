"use client"

import { IconBrandGoogle, IconBrandInstagram, IconBrandWhatsapp, IconCode, IconMessage, IconQrcode } from "@tabler/icons-react"
import type { ReactNode } from "react"
import { api } from "../../../../convex/_generated/api"
import { EmptyState, PageBody, PageHeader, RelativeTime, StatusBadge, SystemBanner, useWorkspaceQuery } from "@/components/dashboard/kit"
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

/** Spec §7.9 Channels overview: one card per channel and capture surface. */
export function ChannelsOverview() {
    const channels = useChannels()
    const overview = useWorkspaceQuery(api.channels.queries.overview, {})
    if (!channels || !overview) {
        return <PageBody><PageHeader title="Channels" /><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-44 rounded-xl" />)}</div></PageBody>
    }
    const primary = (type: "whatsapp" | "sms") => channels.find(c => c.type === type && c.isDefault) ?? channels.find(c => c.type === type)
    const whatsapp = primary("whatsapp")
    const sms = primary("sms")
    const onlyDemo = channels.length > 0 && channels.every(channel => channel.demo)
    const linkCard = (kind: "qr" | "website_widget" | "instagram" | "google_business", icon: ReactNode, tint: string, title: string, body: string) => (
        <ChannelCard icon={icon} tint={tint} title={title} body={body} meta={`${overview.links[kind]} active ${overview.links[kind] === 1 ? "link" : "links"}`}>
            <LinkButton variant="outline" size="sm" href={`/dashboard/channels/qr?new=1&kind=${kind}`}>Create</LinkButton>
            {overview.links[kind] > 0 && <LinkButton variant="ghost" size="sm" href="/dashboard/channels/qr">Manage</LinkButton>}
        </ChannelCard>
    )
    return (
        <PageBody>
            <PageHeader title="Channels" description="Connect WhatsApp and SMS, and create QR codes and links that bring customers to your chat." />
            {onlyDemo && <SystemBanner>You are using the demo channel. Connect WhatsApp to message real customers.</SystemBanner>}
            {channels.length === 0 && (
                <EmptyState icon={<IconMessage aria-hidden />} title="No channels yet" body="Start with the demo channel to try Culio, then connect WhatsApp or SMS when you're ready."
                    actions={<LinkButton href="/dashboard/channels/whatsapp">Set up a channel</LinkButton>} />
            )}
            <section aria-labelledby="channels-messaging" className="grid gap-2.5">
                <GroupLabel id="channels-messaging">Messaging</GroupLabel>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    <ChannelCard icon={<IconBrandWhatsapp aria-hidden />} tint="bg-green-600" title="WhatsApp Business" status={channelStatus(whatsapp)}
                        body={whatsapp ? <>
                            <p>{whatsapp.displayName}{whatsapp.phoneNumber ? ` · ${whatsapp.phoneNumber}` : ""}</p>
                            <p>{whatsapp.lastActivityAt ? <>Last activity <RelativeTime at={whatsapp.lastActivityAt} /></> : "No activity yet"} · {overview.periodWhatsappMessages} live messages this month</p>
                        </> : "Reply to enquiries and send campaigns on WhatsApp."}>
                        <LinkButton variant={whatsapp?.status === "connected" ? "outline" : "default"} size="sm" href="/dashboard/channels/whatsapp">
                            {!whatsapp ? "Connect" : whatsapp.status === "connected" ? "Manage" : "Reconnect"}
                        </LinkButton>
                    </ChannelCard>
                    <ChannelCard icon={<IconMessage aria-hidden />} tint="bg-sky-500" title="SMS" status={channelStatus(sms)}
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
                    {linkCard("qr", <IconQrcode aria-hidden />, "bg-orange-500", "QR codes", "Print a code for your counter, menu or flyers. Scans open a chat with a ready-to-send message.")}
                    {linkCard("website_widget", <IconCode aria-hidden />, "bg-indigo-500", "Website widget", "Add a floating chat button to your website.")}
                    {linkCard("instagram", <IconBrandInstagram aria-hidden />, "bg-pink-500", "Instagram link", "A tracked chat link for your bio and stories.")}
                    {linkCard("google_business", <IconBrandGoogle aria-hidden />, "bg-sky-600", "Google Business link", "A tracked chat link for your Google Business Profile.")}
                </div>
            </section>
        </PageBody>
    )
}
