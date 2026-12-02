import { IconBriefcaseFilled } from "@tabler/icons-react"
import type { Metadata } from "next"

import { TopicHub } from "@/components/marketing/topic-hub"
import { topicSections } from "@/components/marketing/topics"

export const metadata: Metadata = {
    title: "Use cases | Culio",
    description: "How salons, clinics, restaurants, shops and other local businesses use Culio to answer customers and follow up on WhatsApp and SMS.",
    alternates: { canonical: "/use-cases" },
}

export default function UseCasesPage() {
    return (
        <TopicHub
            icon={IconBriefcaseFilled}
            kind="Use cases"
            title="Built for businesses that"
            accent="live on WhatsApp"
            description="See how Culio works for your kind of business."
            section={topicSections.industries}
        />
    )
}
