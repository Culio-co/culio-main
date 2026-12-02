import type { ComponentType } from "react"

import { aiAssistantScenes } from "./ai-assistant"
import { analyticsScenes } from "./analytics"
import { automationsScenes } from "./automations"
import { campaignsScenes } from "./campaigns"
import { contactsScenes } from "./contacts"
import { inboxScenes } from "./inbox"
import { instagramScenes } from "./instagram"
import { qrCodesScenes } from "./qr-codes"
import { smsScenes } from "./sms"
import { websiteWidgetScenes } from "./website-widget"
import { whatsappScenes } from "./whatsapp"

/* One hairline scene per How it works step, keyed by product or channel page slug (`topics/product.ts`, `topics/channels.ts`). */

type StepScene = ComponentType<{ play: boolean }>

export const productScenes: Record<string, readonly StepScene[]> = {
    "ai-assistant": aiAssistantScenes,
    inbox: inboxScenes,
    campaigns: campaignsScenes,
    automations: automationsScenes,
    contacts: contactsScenes,
    analytics: analyticsScenes,
    whatsapp: whatsappScenes,
    sms: smsScenes,
    "website-widget": websiteWidgetScenes,
    instagram: instagramScenes,
    "qr-codes": qrCodesScenes,
}
