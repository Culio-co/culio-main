import { appHref } from "@/lib/site-urls"
import {
    ArticleIcon,
    CalendarDotsIcon,
    ChartBarIcon,
    ChatIcon,
    ChatsIcon,
    CodeIcon,
    FileTextIcon,
    InstagramLogoIcon,
    LightningIcon,
    MegaphoneIcon,
    QuestionIcon,
    RocketIcon,
    ShieldIcon,
    StorefrontIcon,
    UserPlusIcon,
    XLogoIcon,
} from "@phosphor-icons/react/ssr"
import type { IconWeight } from "@phosphor-icons/react"
import { IconBrandWhatsapp } from "@tabler/icons-react"
import { createElement, type ComponentType } from "react"

/** Phosphor icons fit this shape; the odd Tabler icon is wrapped to match. */
export type NavigationIcon = ComponentType<{ className?: string; weight?: IconWeight }>

// Phosphor's WhatsApp mark reads poorly at menu size, so this one stays on Tabler.
function WhatsappIcon({ className }: { className?: string }) {
    return createElement(IconBrandWhatsapp, { className, stroke: 1.75 })
}

export interface NavigationItem {
    title: string
    description: string
    href: string
    icon: NavigationIcon
    tags?: { label: string; href: string; arrow?: boolean }[]
}

export interface NavigationColumn {
    title: string
    items: NavigationItem[]
}

const overview = "/#how-it-works"
const walkthrough = "/#how-it-works-heading"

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
                description: "Draft replies and sum up chats for your team",
                href: "/product/ai-assistant",
                icon: ChatsIcon,
                tags: [
                    { label: "AI assistant", href: "/product/ai-assistant" },
                    { label: "Shared inbox", href: "/product/inbox", arrow: true },
                ],
            },
            {
                title: "Lead Capture",
                description: "Turn conversations into qualified leads",
                href: "/product/contacts",
                icon: UserPlusIcon,
                tags: [
                    { label: "Contacts", href: "/product/contacts", arrow: true },
                    { label: "QR codes", href: "/channels/qr-codes", arrow: true },
                ],
            },
            {
                title: "Appointment Booking",
                description: "Take requests in chat and send reminders",
                href: "/product/automations",
                icon: CalendarDotsIcon,
            },
            {
                title: "Follow-ups",
                description: "Keep conversations going automatically",
                href: "/product/automations",
                icon: LightningIcon,
                tags: [
                    { label: "Automations", href: "/product/automations", arrow: true },
                    { label: "Use cases", href: "/use-cases", arrow: true },
                ],
            },
            {
                title: "Campaigns",
                description: "Send updates and offers to your audience",
                href: "/product/campaigns",
                icon: MegaphoneIcon,
            },
            {
                title: "Analytics",
                description: "See how conversations and campaigns perform",
                href: "/product/analytics",
                icon: ChartBarIcon,
            },
        ],
    },
    {
        title: "Channels",
        items: [
            {
                title: "WhatsApp Business",
                description: "Talk to customers where they already chat",
                href: "/channels/whatsapp",
                icon: WhatsappIcon,
            },
            {
                title: "Website Widget",
                description: "Let visitors start a chat from your site",
                href: "/channels/website-widget",
                icon: CodeIcon,
            },
            {
                title: "Instagram Links",
                description: "Share a tracked chat link in your bio",
                href: "/channels/instagram",
                icon: InstagramLogoIcon,
            },
            {
                title: "SMS",
                description: "Reach customers without WhatsApp",
                href: "/channels/sms",
                icon: ChatIcon,
            },
        ],
    },
]

export const resourceColumns: NavigationColumn[] = [
    {
        title: "Resources",
        items: [
            {
                title: "Culio Blog",
                description: "Read product updates and practical advice",
                href: "/blog",
                icon: ArticleIcon,
            },
            {
                title: "Getting Started",
                description: "Connect, teach, and set up your AI agent",
                href: overview,
                icon: RocketIcon,
            },
            {
                title: "Contact Support",
                description: "Get help from the Culio team",
                href: "/contact",
                icon: QuestionIcon,
            },
            {
                title: "Culio on X",
                description: "Follow the latest from the team",
                href: "https://twitter.com/culioco",
                icon: XLogoIcon,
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
                icon: ChatsIcon,
            },
            {
                title: "Culio for Business",
                description: "Explore AI for your customer conversations",
                href: "/#get-started",
                icon: StorefrontIcon,
            },
            {
                title: "Create an Account",
                description: "Get started with your own Culio workspace",
                href: appHref("/sign-up"),
                icon: UserPlusIcon,
            },
            {
                title: "Privacy Policy",
                description: "Learn how Culio handles personal data",
                href: "/legal/privacy",
                icon: ShieldIcon,
            },
            {
                title: "Terms of Service",
                description: "Read the terms for using Culio",
                href: "/legal/terms",
                icon: FileTextIcon,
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
