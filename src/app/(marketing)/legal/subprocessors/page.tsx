import type { Metadata } from "next"
import Link from "next/link"

import { LEGAL_EMAIL } from "@/components/legal/legal-docs"
import { LegalDocument, LegalTable, type LegalSection } from "@/components/legal/legal-document"

export const metadata: Metadata = {
    title: "Subprocessors | Culio",
    description: "The third-party providers that help Culio run its platform and may process customer data.",
    alternates: { canonical: "/legal/subprocessors" },
}

const HEAD = ["Provider", "What they do for Culio", "Data involved", "Location"]

const sections: LegalSection[] = [
    {
        id: "about",
        title: "About this list",
        content: (
            <>
                <p>
                    A subprocessor is a company we use to provide Culio that may process personal
                    data our customers put into the platform, such as their contacts and
                    conversations. Each one is bound by a written agreement that requires it to
                    protect that data and use it only to provide its service to us.
                </p>
                <p>
                    This list forms part of our <Link href="/legal/dpa">Data Processing Agreement</Link>.
                </p>
            </>
        ),
    },
    {
        id: "infrastructure",
        title: "Infrastructure",
        content: (
            <LegalTable
                caption="Infrastructure subprocessors"
                head={HEAD}
                rows={[
                    ["Convex", "Database, backend functions and file storage", "All workspace data: account details, contacts, conversations and settings", "United States"],
                    ["Vercel", "Hosting for culio.co and the Culio app, and cookieless page analytics", "Request data such as IP address and browser, and page views", "United States, served globally"],
                ]}
            />
        ),
    },
    {
        id: "messaging-and-ai",
        title: "Messaging and AI",
        content: (
            <>
                <LegalTable
                    caption="Messaging and AI subprocessors"
                    head={HEAD}
                    rows={[
                        ["Meta Platforms", "WhatsApp Business Platform and Instagram messaging", "Phone numbers, profile names and message content", "Global"],
                        ["OpenRouter", "Routes requests to AI models for the AI assistant", "Conversation content needed to draft a reply", "United States"],
                        ["OpenAI", "AI model used by the assistant, reached through OpenRouter", "Conversation content needed to draft a reply", "United States"],
                    ]}
                />
                <p>
                    We send AI requests with provider data collection turned off, so model providers
                    may not store prompts or use them to train their models.
                </p>
            </>
        ),
    },
    {
        id: "account-and-billing",
        title: "Accounts, email and billing",
        content: (
            <LegalTable
                caption="Account, email and billing subprocessors"
                head={HEAD}
                rows={[
                    ["Resend", "Sends account emails such as verification codes, invitations and notifications", "Names, email addresses and email content", "United States"],
                    // TODO: confirm Bachs's processing location before publishing.
                    ["Bachs", "Takes subscription payments by card and mobile money", "Billing contact details and payment status", "Global"],
                    ["Google", "Sign in with Google, when you choose it", "Name, email address and profile photo", "United States"],
                    ["Microsoft", "Sign in with Microsoft, when you choose it", "Name and email address", "United States"],
                    ["Telegram", "Internal alerts to our team when a new account is created", "Email address of the new user", "Global"],
                ]}
            />
        ),
    },
    {
        id: "your-integrations",
        title: "Integrations you connect",
        content: (
            <p>
                Services you choose to connect to your workspace, such as a CRM, are not our
                subprocessors. Data you send to them is shared on your instructions and is covered
                by your own agreement with that provider.
            </p>
        ),
    },
    {
        id: "changes",
        title: "Changes and notice",
        content: (
            <>
                <p>
                    Before we add or replace a subprocessor, we update this page at least 30 days in
                    advance, unless we need to act sooner to keep the service running or secure.
                </p>
                <p>
                    To be emailed about changes, write to{" "}
                    <a href={`mailto:${LEGAL_EMAIL}?subject=Subprocessor%20updates`}>{LEGAL_EMAIL}</a> with
                    the subject &quot;Subprocessor updates&quot;. If you have a reasonable objection
                    to a new subprocessor, tell us within that notice period and we&apos;ll work with
                    you to resolve it, as described in the DPA.
                </p>
            </>
        ),
    },
]

export default function SubprocessorsPage() {
    return (
        <LegalDocument
            slug="subprocessors"
            intro={<p>The third-party providers that help us run Culio and may process data our customers store in it.</p>}
            sections={sections}
        />
    )
}
