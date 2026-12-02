import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { TopicPage } from "@/components/marketing/topic-page"
import { findTopic, topicMetadata, topicSections } from "@/components/marketing/topics"

const section = topicSections.product

export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
    const topic = findTopic(section, (await params).slug)
    return topic ? topicMetadata(section, topic) : { title: "Not found | Culio", robots: { index: false } }
}

export default async function Page({ params }: PageProps<"/product/[slug]">) {
    const topic = findTopic(section, (await params).slug)
    if (!topic) notFound()
    return <TopicPage kind={section.kind} topic={topic} />
}
