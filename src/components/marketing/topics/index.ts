import type { Metadata } from "next"

import { channels } from "./channels"
import { industries } from "./industries"
import { product } from "./product"
import type { Topic, TopicSection } from "./types"

export const topicSections = { product, channels, industries }

const all = Object.values(topicSections)

export const hrefOf = (section: TopicSection, topic: Topic) => `${section.base}/${topic.slug}`

export function findTopic(section: TopicSection, slug: string) {
    return section.topics.find(topic => topic.slug === slug)
}

export function topicMetadata(section: TopicSection, topic: Topic): Metadata {
    const title = `${topic.name} | Culio`
    const description = topic.seo ?? topic.description
    const url = `https://culio.co${hrefOf(section, topic)}`
    return { title, description, alternates: { canonical: hrefOf(section, topic) }, openGraph: { title, description, url } }
}

/** Every topic page, for the sitemap. */
export const topicHrefs = all.flatMap(section => section.topics.map(topic => hrefOf(section, topic)))
