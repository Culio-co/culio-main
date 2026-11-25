import { IconBrandWhatsapp, IconMessage } from "@tabler/icons-react"
import { cn } from "@/lib/utils"
import { CHANNEL_LABELS, type ChannelType } from "./labels"

/** WhatsApp / SMS glyph with an accessible label. */
export function ChannelGlyph({ channel, className }: { channel: ChannelType; className?: string }) {
    const Icon = channel === "whatsapp" ? IconBrandWhatsapp : IconMessage
    return <Icon className={cn("size-3.5 shrink-0", className)} aria-label={CHANNEL_LABELS[channel]} role="img" stroke={1.75} />
}
