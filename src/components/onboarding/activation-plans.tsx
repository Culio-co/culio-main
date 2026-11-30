import type { ReactNode } from "react"
import Image from "next/image"
import {
    IconArmchair,
    IconArrowsSplit2,
    IconChartLine,
    IconCode,
    IconId,
    IconMessageFilled,
    IconQrcode,
    IconWorld,
} from "@tabler/icons-react"
import { SiWhatsapp } from "react-icons/si"

type FeatureLogo = {
    name: string
    icon: ReactNode
}

export type PlanFeature = {
    label: string
    logos?: FeatureLogo[]
    inset?: boolean
    icon?: ReactNode
}

export type ActivationPlan = {
    id: "trial" | "core" | "enterprise"
    name: string
    description: string
    features: PlanFeature[]
}

const channels = [
    { name: "WhatsApp", icon: <SiWhatsapp className="text-success" /> },
    { name: "SMS", icon: <IconMessageFilled className="text-info" /> },
]

const captureSources = [
    { name: "QR codes", icon: <IconQrcode className="text-chart-3" /> },
    { name: "Website widget", icon: <IconWorld className="text-primary" /> },
    {
        name: "Instagram bio links",
        icon: (
            <Image
                src="/assets/instagram.webp"
                alt=""
                width={12}
                height={12}
                unoptimized
                className="size-3.75 md:size-3"
            />
        ),
    },
    {
        name: "Google Business Profile links",
        icon: (
            <Image
                src="/assets/google-g.svg"
                alt=""
                width={12}
                height={12}
                unoptimized
                className="size-3.75 md:size-3"
            />
        ),
    },
]

export const activationPlans: ActivationPlan[] = [
    {
        id: "trial",
        name: "Free trial",
        description: "Try Culio with sample conversations.",
        features: [
            { label: "Demo inbox", logos: channels },
            { label: "Demo capture links", logos: captureSources },
            { label: "Up to 100 contacts", inset: true, icon: <IconId /> },
            { label: "Demo workspace" },
            { label: "One team seat", inset: true, icon: <IconArmchair /> },
            { label: "Conversation analytics", inset: true, icon: <IconChartLine /> },
            { label: "Campaign drafts and saved replies" },
            { label: "One active automation" },
            { label: "Review and referral flows" },
        ],
    },
    {
        id: "core",
        name: "Core",
        description: "Answer customers and follow up as a team.",
        features: [
            { label: "Live customer chats", logos: channels },
            { label: "Lead capture links", logos: captureSources },
            { label: "Up to 10,000 contacts", inset: true, icon: <IconId /> },
            { label: "Shared team inbox" },
            { label: "Five team seats", inset: true, icon: <IconArmchair /> },
            { label: "Conversation analytics", inset: true, icon: <IconChartLine /> },
            { label: "Targeted campaigns" },
            { label: "Ten active automations" },
            { label: "Review and referral flows" },
        ],
    },
    {
        id: "enterprise",
        name: "Enterprise",
        description: "Run customer operations across locations.",
        features: [
            { label: "Everything in Core" },
            { label: "Multi-location management" },
            { label: "Branch routing", inset: true, icon: <IconArrowsSplit2 /> },
            { label: "Custom roles and permissions" },
            { label: "Custom contact fields" },
            { label: "Advanced automations" },
            { label: "API access and webhooks", inset: true, icon: <IconCode /> },
            { label: "Advanced reporting" },
            { label: "Response time tracking" },
        ],
    },
]
