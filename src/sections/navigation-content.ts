import { appHref } from "@/lib/site-urls"
import {
    IconArticle,
    IconBolt,
    IconBrandInstagram,
    IconBrandWhatsapp,
    IconBrandX,
    IconBuildingStore,
    IconCalendarEvent,
    IconChartBar,
    IconCode,
    IconFileText,
    IconHelpCircle,
    IconHistory,
    IconMap,
    IconMessage,
    IconMessages,
    IconPlug,
    IconRocket,
    IconShield,
    IconSpeakerphone,
    IconUserPlus,
    type TablerIcon,
} from "@tabler/icons-react"

export interface NavigationItem {
    title: string
    description: string
    href: string
    icon: TablerIcon
    tags?: { label: string; href: string; arrow?: boolean }[]
}

export interface NavigationColumn {
    title: string
    items: NavigationItem[]
}

const overview = "/#how-it-works"
const walkthrough = "/#how-it-works-heading"
const captureLinks = appHref("/dashboard/channels/qr")

export const announcement: { href: string; parts: { text: string; emphasize?: boolean }[] } = {
    href: overview,
    parts: [
        { text: "Meet " },
        { text: "Culio", emphasize: true },
        { text: " — your AI for customer conversations. " },
        { text: "See how it works", emphasize: true },
    ],
}

export const navLinks = [
    { label: "Pricing", href: "/pricing" },
    { label: "Blog", href: "/blog" },
]

export const productColumns: NavigationColumn[] = [
    {
        title: "Workflows",
        items: [
            {
                title: "AI Replies",
                description: "Answer questions with your business knowledge",
                href: overview,
                icon: IconMessages,
                tags: [
                    { label: "AI agent", href: walkthrough },
                    { label: "Shared inbox", href: appHref("/dashboard/inbox"), arrow: true },
                ],
            },
            {
                title: "Lead Capture",
                description: "Turn conversations into qualified leads",
                href: captureLinks,
                icon: IconUserPlus,
                tags: [
                    { label: "Contacts", href: appHref("/dashboard/contacts"), arrow: true },
                    { label: "QR codes", href: `${captureLinks}?new=1&kind=qr`, arrow: true },
                ],
            },
            {
                title: "Appointment Booking",
                description: "Help customers book directly in chat",
                href: walkthrough,
                icon: IconCalendarEvent,
            },
            {
                title: "Follow-ups",
                description: "Keep conversations going automatically",
                href: appHref("/dashboard/automations"),
                icon: IconBolt,
                tags: [
                    { label: "Automations", href: appHref("/dashboard/automations"), arrow: true },
                    { label: "Templates", href: appHref("/dashboard/templates"), arrow: true },
                ],
            },
            {
                title: "Campaigns",
                description: "Send updates and offers to your audience",
                href: appHref("/dashboard/campaigns"),
                icon: IconSpeakerphone,
            },
            {
                title: "Analytics",
                description: "See how conversations and campaigns perform",
                href: appHref("/dashboard/analytics"),
                icon: IconChartBar,
            },
        ],
    },
    {
        title: "Channels",
        items: [
            {
                title: "WhatsApp Business",
                description: "Talk to customers where they already chat",
                href: appHref("/dashboard/channels/whatsapp"),
                icon: IconBrandWhatsapp,
            },
            {
                title: "Website Widget",
                description: "Let visitors start a chat from your site",
                href: `${captureLinks}?new=1&kind=website_widget`,
                icon: IconCode,
            },
            {
                title: "Instagram Links",
                description: "Share a tracked chat link in your bio",
                href: `${captureLinks}?new=1&kind=instagram`,
                icon: IconBrandInstagram,
            },
            {
                title: "SMS",
                description: "Set up a sender and try test messages",
                href: appHref("/dashboard/channels/sms"),
                icon: IconMessage,
            },
            {
                title: "Integrations",
                description: "Manage the tools you connect to Culio",
                href: appHref("/dashboard/integrations"),
                icon: IconPlug,
            },
        ],
    },
]

export const resourceColumns: NavigationColumn[] = [
    {
        title: "Resources",
        items: [
            {
                title: "Roadmap",
                description: "See what we’re building next",
                href: "/roadmap",
                icon: IconMap,
            },
            {
                title: "Changelog",
                description: "See what’s shipped in Culio",
                href: "/roadmap#changelog",
                icon: IconHistory,
            },
            {
                title: "Culio Blog",
                description: "Read product updates and practical advice",
                href: "/blog",
                icon: IconArticle,
            },
            {
                title: "Getting Started",
                description: "Connect, teach, and set up your AI agent",
                href: overview,
                icon: IconRocket,
            },
            {
                title: "Contact Support",
                description: "Get help from the Culio team",
                href: "/contact",
                icon: IconHelpCircle,
            },
            {
                title: "Culio on X",
                description: "Follow the latest from the team",
                href: "https://twitter.com/culioco",
                icon: IconBrandX,
            },
        ],
    },
    {
        title: "",
        items: [
            {
                title: "Product Walkthrough",
                description: "See how a customer conversation flows",
                href: walkthrough,
                icon: IconMessages,
            },
            {
                title: "Culio for Business",
                description: "Explore AI for your customer conversations",
                href: "/#early-access",
                icon: IconBuildingStore,
            },
            {
                title: "Create an Account",
                description: "Get started with your own Culio workspace",
                href: appHref("/sign-up"),
                icon: IconUserPlus,
            },
            {
                title: "Privacy Policy",
                description: "Learn how Culio handles personal data",
                href: "/privacy",
                icon: IconShield,
            },
            {
                title: "Terms of Service",
                description: "Read the terms for using Culio",
                href: "/terms",
                icon: IconFileText,
            },
        ],
    },
]

export const feature = {
    eyebrow: "Shared inbox",
    badge: "Explore",
    title: "Every customer conversation, one place to reply.",
    href: overview,
    storyLabel: "Use case",
    storyTitleLead: "How a salon can",
    storyTitleAccent: "book appointments",
    storyTitleMiddle: "right",
    storyTitleTail: "in the conversation.",
    storyHref: walkthrough,
    storiesLabel: "Explore use cases",
    storiesDescription: "See how Culio responds to common requests",
    storiesHref: walkthrough,
}

export const resourceFeature = {
    logoSrc: "/assets/culio-logo-icon.svg",
    logoAlt: "Culio",
    title: "Talk to the Culio team.",
    description: "Tell us how your business talks to customers.",
    href: "/contact",
    linkLabel: "Get in touch",
    linkDescription: "Send us a message",
}
