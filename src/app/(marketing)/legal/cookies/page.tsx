import type { Metadata } from "next"
import Link from "next/link"

import { LEGAL_EMAIL } from "@/components/legal/legal-docs"
import { LegalDocument, LegalTable, type LegalSection } from "@/components/legal/legal-document"

export const metadata: Metadata = {
    title: "Cookie Policy | Culio",
    description: "The cookies and similar technologies culio.co and the Culio app use, and how to change your choices.",
    alternates: { canonical: "/legal/cookies" },
}

const sections: LegalSection[] = [
    {
        id: "what-are-cookies",
        title: "What cookies are",
        content: (
            <>
                <p>
                    Cookies are small text files a website stores in your browser. Similar
                    technologies, such as local storage and session storage, do the same job in a
                    different place. In this policy we call all of them &quot;cookies&quot;.
                </p>
                <p>
                    Some cookies are set by us (first-party cookies). Others are set by services we
                    embed, such as our booking calendar (third-party cookies).
                </p>
            </>
        ),
    },
    {
        id: "categories",
        title: "How we group cookies",
        content: (
            <>
                <p>Our cookie banner groups cookies into four categories:</p>
                <ul>
                    <li>
                        <strong>Necessary.</strong> Needed for the site and app to work, such as
                        keeping you signed in and remembering your cookie choice. These are always on.
                    </li>
                    <li>
                        <strong>Measurement.</strong> Help us understand how the site is used so we
                        can improve it.
                    </li>
                    <li>
                        <strong>Experience.</strong> Remember preferences and power embedded features
                        such as the demo booking calendar.
                    </li>
                    <li>
                        <strong>Marketing.</strong> If you allow Marketing cookies, we use Meta
                        Pixel and Meta&apos;s Conversions API on the Culio homepage to measure
                        campaign visits. For server-side page views, we share the homepage URL,
                        event time, IP address, browser information and Meta cookie identifiers
                        where available.
                    </li>
                </ul>
                <p>
                    Anything outside the necessary category only runs if you allow it in the cookie
                    banner.
                </p>
            </>
        ),
    },
    {
        id: "cookies-we-use",
        title: "Cookies we use",
        content: (
            <>
                <LegalTable
                    caption="Cookies and storage used by Culio"
                    head={["Name", "Purpose", "Category", "Duration"]}
                    rows={[
                        ["privacy-consent-storage", "Remembers your choices in the cookie banner.", "Necessary", "1 year"],
                        ["better-auth.session_token", "Keeps you signed in to the Culio app (app.culio.co).", "Necessary", "Up to 7 days"],
                        ["culio-marketing-theme", "Remembers whether you chose the light or dark theme.", "Necessary", "1 year"],
                        ["sidebar_state", "Remembers whether the app sidebar is open or closed.", "Necessary", "7 days"],
                        ["culio:signup-terms:*", "Remembers that you accepted the terms while you finish signing up.", "Necessary", "Browser session"],
                        ["Cal.com", "Runs the demo booking calendar when you open it.", "Experience", "Set by Cal.com"],
                    ]}
                />
                <p>
                    Durations are approximate and can change when our providers update their
                    software. Names ending in <strong>*</strong> include an identifier.
                </p>
            </>
        ),
    },
    {
        id: "analytics",
        title: "Analytics",
        content: (
            <>
                <p>
                    We use Vercel Web Analytics to count page views and see which pages are useful. It
                    doesn&apos;t use cookies, doesn&apos;t follow you across other websites, and
                    doesn&apos;t build advertising profiles. Page views on sign-in links and invitations
                    are left out so that private links are never recorded.
                </p>
                <p>
                    If you allow Measurement cookies, we load Google Analytics through Google Tag
                    Manager on our public marketing pages to measure visits and how people use the
                    site. You can change your choice in the site&apos;s cookie settings.
                </p>
            </>
        ),
    },
    {
        id: "your-choices",
        title: "Your choices",
        content: (
            <>
                <p>
                    When you first visit culio.co, the cookie banner lets you accept or reject
                    non-essential cookies, or choose by category. You can change your mind at any
                    time from the cookie settings on the site.
                </p>
                <p>
                    You can also block or delete cookies in your browser settings. If you block
                    necessary cookies, parts of the site and app, such as signing in, won&apos;t
                    work.
                </p>
            </>
        ),
    },
    {
        id: "changes",
        title: "Changes to this policy",
        content: (
            <p>
                We update this policy when we add or remove cookies. The date at the top shows when
                it last changed.
            </p>
        ),
    },
    {
        id: "contact",
        title: "Contact us",
        content: (
            <p>
                Questions about cookies can be sent to <a href={`mailto:${LEGAL_EMAIL}`}>{LEGAL_EMAIL}</a>.
                For how we handle personal data more generally, read our{" "}
                <Link href="/legal/privacy">Privacy Policy</Link>.
            </p>
        ),
    },
]

export default function CookiesPage() {
    return (
        <LegalDocument
            slug="cookies"
            intro={<p>The cookies and similar technologies Culio uses, why we use them, and how you can change your choices.</p>}
            sections={sections}
        />
    )
}
