import Link from "next/link"
import type { ReactNode } from "react"

import { MarketingThemeToggle } from "@/components/common/marketing-theme-toggle"
import { appHref } from "@/lib/site-urls"
import { cn } from "@/lib/utils"

type FooterDestination = { label: string; href: string }

const emailHref = "mailto:contact@culio.co"
const xHref = "https://twitter.com/culioco"

const linkColumns: { title: string; links: FooterDestination[] }[] = [
    {
        title: "Products",
        links: [
            { label: "AI customer assistant", href: "/#how-it-works" },
            { label: "Shared inbox", href: appHref("/dashboard/inbox") },
            { label: "WhatsApp Business", href: appHref("/dashboard/channels/whatsapp") },
            { label: "SMS messaging", href: appHref("/dashboard/channels/sms") },
            { label: "Contact management", href: appHref("/dashboard/contacts") },
            { label: "QR codes and links", href: appHref("/dashboard/channels/qr") },
            { label: "Campaigns", href: appHref("/dashboard/campaigns") },
            { label: "Automations", href: appHref("/dashboard/automations") },
            { label: "Analytics", href: appHref("/dashboard/analytics") },
            { label: "Integrations", href: appHref("/dashboard/integrations") },
        ],
    },
    {
        title: "Use cases",
        links: [
            { label: "Faqs", href: "/pricing#faq" },
            { label: "Qualify new leads", href: appHref("/dashboard/contacts") },
            { label: "Book appointments", href: "/#how-it-works" },
            { label: "Automate follow-ups", href: appHref("/dashboard/automations") },
            { label: "Manage incoming chats", href: appHref("/dashboard/inbox") },
            { label: "Bring customers back", href: appHref("/dashboard/segments") },
            { label: "Send customer updates", href: appHref("/dashboard/campaigns") },
            { label: "Capture walk-in leads", href: appHref("/dashboard/channels/qr") },
        ],
    },
    {
        title: "Resources",
        links: [
            { label: "Plans and billing", href: appHref("/dashboard/billing/plans") },
            { label: "Getting started", href: appHref("/sign-up") },
            { label: "Open the dashboard", href: appHref("/dashboard") },
            { label: "Workspace setup", href: appHref("/onboarding") },
            { label: "Channel setup", href: appHref("/dashboard/channels") },
            { label: "Message templates", href: appHref("/dashboard/templates") },
            { label: "Import contacts", href: appHref("/dashboard/contacts/import") },
            { label: "Audience segments", href: appHref("/dashboard/segments") },
            { label: "Notification settings", href: appHref("/dashboard/notifications/preferences") },
            { label: "API settings", href: appHref("/dashboard/settings/api") },
            { label: "Reset your password", href: appHref("/forgot-password") },
        ],
    },
    {
        title: "Company",
        links: [
            { label: "About Culio", href: "/terms#about-culio" },
            { label: "Product roadmap", href: "/roadmap" },
            { label: "Blog", href: "/blog" },
            { label: "Contact us", href: "/contact" },
            { label: "Email the team", href: emailHref },
            { label: "Follow Culio on X", href: xHref },
            { label: "Share feedback", href: `${emailHref}?subject=Culio%20feedback` },
            { label: "Early access", href: "/#get-started" },
            { label: "Data security", href: "/privacy#security" },
            { label: "Your privacy rights", href: "/privacy#your-rights" },
        ],
    },
]

const legalLinks: FooterDestination[] = [
    { label: "Terms and Conditions", href: "/terms" },
    { label: "Privacy Policy", href: "/privacy" },
    { label: "Report abuse", href: `${emailHref}?subject=Report%20abuse` },
]

function FooterLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
    return (
        <Link
            href={href}
            className={cn("flex min-h-14 items-center px-5 text-sm text-muted-foreground transition-colors hover:bg-muted/70 hover:text-primary focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none sm:px-8 md:min-h-16 md:text-base", className)}
        >
            {children}
        </Link>
    )
}

function Spacer({ className }: { className: string }) {
    return (
        <div aria-hidden="true" className={cn("border-b border-dashed border-border bg-muted", className)}>
            <div className="h-full w-full rounded-lg bg-background" />
        </div>
    )
}

export default function Footer() {
    return (
        <footer aria-labelledby="footer-title" className="border-t border-dashed border-border bg-background">
            <h2 id="footer-title" className="sr-only">Footer</h2>
            <div className="mx-auto w-full max-w-[calc(100%-2rem)] border-x border-dashed border-border md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312">
                <Spacer className="h-12 md:h-14" />

                <nav aria-label="Footer" className="grid grid-cols-2 border-b border-dashed border-border lg:grid-cols-4">
                    {linkColumns.map((column, index) => (
                        <div
                            key={column.title}
                            className={cn("border-dashed border-border", index % 2 === 0 && "border-r", index === 1 && "lg:border-r", index < 2 && "border-b lg:border-b-0")}
                        >
                            <h3 className="flex min-h-16 items-center border-b border-dashed border-border px-5 text-sm font-medium sm:px-8 md:min-h-22 md:text-base">
                                {column.title}
                            </h3>
                            {/* The last link gets a rule too; -mb-px lands it on the cell's own edge when the column fills its row. */}
                            <ul className="-mb-px divide-y divide-dashed divide-border border-b border-dashed border-border">
                                {column.links.map(({ label, href }) => (
                                    <li key={label}>
                                        <FooterLink href={href}>{label}</FooterLink>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </nav>

                <Spacer className="h-12 md:h-24" />

                <div className="grid grid-cols-2 border-b border-dashed border-border lg:grid-cols-4">
                    <p className="flex min-h-14 items-center border-r border-b border-dashed border-border px-5 py-2 text-sm text-muted-foreground sm:px-8 md:min-h-16 md:text-base lg:border-b-0">
                        © 2026 Culio
                    </p>
                    {legalLinks.map(({ label, href }, index) => (
                        <FooterLink
                            key={label}
                            href={href}
                            className={cn("border-dashed border-border text-foreground", index === 0 && "border-b lg:border-r lg:border-b-0", index === 1 && "border-r")}
                        >
                            {label}
                        </FooterLink>
                    ))}
                </div>

                <div className="grid grid-cols-[1fr_auto] border-b border-dashed border-border md:grid-cols-2">
                    <Link
                        href="/status"
                        prefetch={false}
                        className="group flex min-h-16 items-center gap-3 px-5 text-sm text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:px-8 md:min-h-20 md:text-base lg:px-12"
                    >
                        <span aria-hidden="true" className="relative flex size-2 shrink-0">
                            <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60 motion-reduce:hidden" />
                            <span className="relative inline-flex size-2 rounded-full bg-primary" />
                        </span>
                        <span className="group-hover:underline group-hover:underline-offset-4">System status</span>
                    </Link>
                    <div className="flex items-center justify-end pr-5 sm:pr-8 md:px-8 lg:px-12">
                        <MarketingThemeToggle />
                    </div>
                </div>

                <Spacer className="h-12 md:h-14" />
            </div>
        </footer>
    )
}
