"use client"

import { IconBrandGoogle, IconBrandInstagram, IconBrandWhatsapp, IconCode, IconMessage, IconQrcode } from "@tabler/icons-react"
import type { ReactNode } from "react"
import { api } from "../../../../convex/_generated/api"
import { EmptyState, PageBody, PageHeader, RelativeTime, StatusBadge, SystemBanner, useWorkspaceQuery } from "@/components/dashboard/kit"
import { Skeleton } from "@/components/ui/skeleton"
import { LinkButton } from "@/components/dashboard/messaging/form"

type Channel = NonNullable<ReturnType<typeof useChannels>>[number]
function useChannels() {
    return useWorkspaceQuery(api.channels.queries.list, {})
}

function ChannelCard({ icon, title, body, status, children }: { icon: ReactNode; title: string; body: ReactNode; status?: ReactNode; children: ReactNode }) {
    return (
        <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-semibold">{icon}{title}</h2>
                {status}
            </div>
            <div className="text-sm text-muted-foreground">{body}</div>
            <div className="mt-auto flex flex-wrap gap-2">{children}</div>
        </section>
    )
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
        return <PageBody><PageHeader title="Channels" /><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-40" />)}</div></PageBody>
    }
    const primary = (type: "whatsapp" | "sms") => channels.find(c => c.type === type && c.isDefault) ?? channels.find(c => c.type === type)
    const whatsapp = primary("whatsapp")
    const sms = primary("sms")
    const onlyDemo = channels.length > 0 && channels.every(channel => channel.demo)
    const linkCard = (kind: "qr" | "website_widget" | "instagram" | "google_business", icon: ReactNode, title: string, body: string) => (
        <ChannelCard icon={icon} title={title} body={<>{body}<p className="mt-2">{overview.links[kind]} active {overview.links[kind] === 1 ? "link" : "links"}</p></>}>
            <LinkButton variant="outline" size="sm" href={`/dashboard/channels/qr?new=1&kind=${kind}`}>Create</LinkButton>
            {overview.links[kind] > 0 && <LinkButton variant="ghost" size="sm" href="/dashboard/channels/qr">Manage</LinkButton>}
        </ChannelCard>
    )
    return (
        <PageBody>
            <PageHeader title="Channels" description="Connect WhatsApp and SMS, and create QR codes and links that bring customers to your chat." />
            {onlyDemo && <SystemBanner>You are using the demo channel. Connect WhatsApp to message real customers.</SystemBanner>}
            {channels.length === 0 && (
                <EmptyState title="No channels yet" body="Start with the demo channel to try Culio, then connect WhatsApp or SMS when you're ready."
                    actions={<LinkButton variant="bevel" href="/dashboard/channels/whatsapp">Set up a channel</LinkButton>} />
            )}
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <ChannelCard icon={<IconBrandWhatsapp aria-hidden className="size-5" />} title="WhatsApp Business" status={channelStatus(whatsapp)}
                    body={whatsapp ? <>
                        <p>{whatsapp.displayName}{whatsapp.phoneNumber ? ` · ${whatsapp.phoneNumber}` : ""}</p>
                        <p>{whatsapp.lastActivityAt ? <>Last activity <RelativeTime at={whatsapp.lastActivityAt} /></> : "No activity yet"} · {overview.periodWhatsappMessages} live messages this month</p>
                    </> : "Reply to enquiries and send campaigns on WhatsApp."}>
                    <LinkButton variant={whatsapp?.status === "connected" ? "outline" : "bevel"} size="sm" href="/dashboard/channels/whatsapp">
                        {!whatsapp ? "Connect" : whatsapp.status === "connected" ? "Manage" : "Reconnect"}
                    </LinkButton>
                </ChannelCard>
                <ChannelCard icon={<IconMessage aria-hidden className="size-5" />} title="SMS" status={channelStatus(sms)}
                    body={sms ? <>
                        <p>{sms.senderId ?? sms.displayName}{sms.capabilities.twoWay ? "" : " · one-way"}</p>
                        <p>{overview.smsCredits} SMS credits available · {overview.periodSmsSegments} live segments this month</p>
                    </> : "Reach customers without WhatsApp, and send reminders that arrive without data."}>
                    <LinkButton variant={sms?.status === "connected" ? "outline" : "bevel"} size="sm" href="/dashboard/channels/sms">
                        {!sms ? "Connect" : sms.status === "connected" ? "Manage" : "Reconnect"}
                    </LinkButton>
                </ChannelCard>
                {linkCard("qr", <IconQrcode aria-hidden className="size-5" />, "QR codes", "Print a code for your counter, menu or flyers. Scans open a chat with a ready-to-send message.")}
                {linkCard("website_widget", <IconCode aria-hidden className="size-5" />, "Website widget", "Add a floating chat button to your website.")}
                {linkCard("instagram", <IconBrandInstagram aria-hidden className="size-5" />, "Instagram link", "A tracked chat link for your bio and stories.")}
                {linkCard("google_business", <IconBrandGoogle aria-hidden className="size-5" />, "Google Business link", "A tracked chat link for your Google Business Profile.")}
            </div>
        </PageBody>
    )
}
