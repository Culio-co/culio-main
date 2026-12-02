import type { MarketingIcon } from "@/components/marketing/section-kit"

import type { FaqItem } from "@/components/marketing/faq-section"

/**
 * One public marketing page built from data: a product area, a channel, an industry or a job.
 * Every page renders through `TopicPage`, so adding a page means adding an entry.
 */
export type Topic = {
    slug: string
    /** Short name for links, cards and the nav, such as "Shared inbox". */
    name: string
    icon: MarketingIcon
    /** Headline before the orange accent. */
    title: string
    /** The orange end of the headline. */
    accent: string
    description: string
    /** Card text on the index page, written to wrap to two lines (about 45 to 52 characters). */
    summary?: string
    /** Meta description; defaults to `description`. */
    seo?: string
    highlights: { icon: MarketingIcon; title: string; body: string }[]
    steps: [Step, Step, Step]
    /** System template keys (`convex/templates/system.ts`) shown as starter messages. */
    templates?: string[]
    /** Sample business name used to fill template previews. */
    business?: string
    /** Plan note shown under the highlights, e.g. which plan includes it. */
    plan?: string
    faqs: FaqItem[]
}

type Step = { title: string; body: string }

/** A group of topics served under one route, such as `/product/[slug]`. */
export type TopicSection = {
    /** Route prefix, such as "/product". */
    base: string
    /** Eyebrow label on each page, such as "Product". */
    kind: string
    topics: Topic[]
}
