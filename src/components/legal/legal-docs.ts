import {
    IconAlertOctagonFilled,
    IconCloudDataConnectionFilled,
    IconCookieFilled,
    IconFileCheckFilled,
    IconFileTextFilled,
    IconGaugeFilled,
    IconShieldLockFilled,
    type TablerIcon,
} from "@tabler/icons-react"

export type LegalSlug = "terms" | "privacy" | "cookies" | "acceptable-use" | "dpa" | "subprocessors" | "sla"

export interface LegalDoc {
    slug: LegalSlug
    /** Full title, used for the page heading. */
    title: string
    /** Short label for the document strip. */
    label: string
    description: string
    updated: string
    icon: TablerIcon
    /** Who the document is written for, used to group the index. */
    audience: "everyone" | "customers"
}

export const LEGAL_EMAIL = "contact@culio.co"

/** Every document under /legal, in the order the "More legal documents" links page through them. */
export const LEGAL_DOCS: LegalDoc[] = [
    {
        slug: "terms",
        title: "Terms and Conditions",
        label: "Terms",
        description: "The rules for using culio.co, signing up, and the limits of our responsibility.",
        updated: "October 7, 2026",
        icon: IconFileTextFilled,
        audience: "everyone",
    },
    {
        slug: "privacy",
        title: "Privacy Policy",
        label: "Privacy",
        description: "What personal data we collect, why we collect it, who we share it with, and your rights.",
        updated: "October 7, 2026",
        icon: IconShieldLockFilled,
        audience: "everyone",
    },
    {
        slug: "cookies",
        title: "Cookie Policy",
        label: "Cookies",
        description: "The cookies and similar storage culio.co uses, and how to change your choices.",
        updated: "December 13, 2026",
        icon: IconCookieFilled,
        audience: "everyone",
    },
    {
        slug: "acceptable-use",
        title: "Acceptable Use Policy",
        label: "Acceptable use",
        description: "What you can and can't send through Culio, including WhatsApp and SMS messaging rules.",
        updated: "December 2, 2026",
        icon: IconAlertOctagonFilled,
        audience: "everyone",
    },
    {
        slug: "dpa",
        title: "Data Processing Agreement",
        label: "DPA",
        description: "How we process your customers' personal data on your behalf when you use Culio.",
        updated: "December 2, 2026",
        icon: IconFileCheckFilled,
        audience: "customers",
    },
    {
        slug: "subprocessors",
        title: "Subprocessors",
        label: "Subprocessors",
        description: "The third parties that help us run Culio and may process customer data.",
        updated: "December 2, 2026",
        icon: IconCloudDataConnectionFilled,
        audience: "customers",
    },
    {
        slug: "sla",
        title: "Service Level Agreement",
        label: "SLA",
        description: "Our uptime commitment, how we measure it, and the credits you get if we miss it.",
        updated: "December 2, 2026",
        icon: IconGaugeFilled,
        audience: "customers",
    },
]

export const legalHref = (slug: LegalSlug) => `/legal/${slug}`

export const getLegalDoc = (slug: LegalSlug) => LEGAL_DOCS.find(doc => doc.slug === slug)!
