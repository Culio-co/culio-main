"use client"

import { useInView, useReducedMotion } from "motion/react"
import { useRef, type ComponentType } from "react"

import { AnalyticsScene, AutomationScene, CampaignScene, InboxScene, QrScene, RepliesScene, SegmentScene } from "@/components/features/scenes"
import { LabelScaleLimit } from "@/components/how-it-works/scenes"
import { instagramHero } from "@/components/product-scenes/instagram"
import { smsHero } from "@/components/product-scenes/sms"
import { websiteWidgetHero } from "@/components/product-scenes/website-widget"
import { whatsappHero } from "@/components/product-scenes/whatsapp"

/* The scene shown wide under a product or channel page's hero: the home page's feature scenes for products, and channel-specific ones. */

type SceneComponent = ComponentType<{ play: boolean }>

function AutomationsWide({ play }: { play: boolean }) {
    return (
        <>
            <div className="size-full lg:hidden">
                <AutomationScene play={play} vertical />
            </div>
            <div className="hidden size-full lg:block">
                <AutomationScene play={play} />
            </div>
        </>
    )
}

const SCENES: Record<string, SceneComponent> = {
    "ai-assistant": RepliesScene,
    inbox: InboxScene,
    campaigns: CampaignScene,
    automations: AutomationsWide,
    contacts: SegmentScene,
    analytics: AnalyticsScene,
    whatsapp: whatsappHero,
    sms: smsHero,
    "website-widget": websiteWidgetHero,
    instagram: instagramHero,
    "qr-codes": QrScene,
}

export function ProductHeroScene({ slug }: { slug: string }) {
    const ref = useRef<HTMLDivElement>(null)
    const inView = useInView(ref, { once: true, amount: 0.4 })
    const reduced = useReducedMotion() ?? false
    const Scene = SCENES[slug]
    if (!Scene) return null

    return (
        <div ref={ref} className="relative flex aspect-5/3 w-full justify-center border-b border-dashed border-border sm:aspect-20/9 lg:aspect-5/2">
            {/* 20% shorter than 4:3 / 16:9 / 2:1, with the drawing in the middle 80% of the width, so it draws at four-fifths size.
                Pills and cards may grow a little with the stage, so labels stay readable next to the drawing. */}
            <div className="h-full w-4/5">
                <LabelScaleLimit value={1.2}>{(inView || reduced) && <Scene play={!reduced} />}</LabelScaleLimit>
            </div>
        </div>
    )
}
