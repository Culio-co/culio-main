import type { Metadata } from "next"
import Link from "next/link"

import { LEGAL_EMAIL } from "@/components/legal/legal-docs"
import { LegalDocument, LegalTable, type LegalSection } from "@/components/legal/legal-document"

export const metadata: Metadata = {
    title: "Data Processing Agreement | Culio",
    description: "How Culio processes personal data on behalf of the businesses that use it.",
    alternates: { canonical: "/legal/dpa" },
}

const sections: LegalSection[] = [
    {
        id: "parties",
        title: "Parties and scope",
        content: (
            <>
                <p>
                    This Data Processing Agreement (&quot;DPA&quot;) is between Bhyte Software, the
                    company behind Culio (&quot;Culio&quot;, &quot;we&quot;), and the business that
                    uses Culio (&quot;Customer&quot;, &quot;you&quot;). It forms part of your
                    customer agreement and applies whenever we process personal data on your behalf
                    to provide Culio.
                </p>
                <p>
                    You are the controller of that data and we are your processor. If this DPA and
                    your customer agreement conflict on data protection, this DPA wins.
                </p>
            </>
        ),
    },
    {
        id: "processing-details",
        title: "Details of the processing",
        content: (
            <LegalTable
                caption="Details of the processing"
                head={["Item", "Details"]}
                rows={[
                    ["Subject matter", "Providing the Culio platform: messaging, the AI assistant, campaigns, automations, contacts and analytics."],
                    ["Duration", "For as long as you use Culio, plus the deletion period in section 10."],
                    ["Data subjects", "Your customers and leads, and your team members who use Culio."],
                    ["Types of data", "Names, phone numbers, email addresses, social media handles, message content, booking details, tags and notes you add, and consent records."],
                    ["Sensitive data", "None intended. Don't use Culio to collect health, financial account or other special category data unless we've agreed it in writing."],
                ]}
            />
        ),
    },
    {
        id: "instructions",
        title: "Processing on your instructions",
        content: (
            <>
                <p>
                    We process personal data only on your documented instructions, which are this
                    DPA, your customer agreement and how you configure and use Culio. We&apos;ll tell
                    you if we think an instruction breaks data protection law.
                </p>
                <p>
                    We won&apos;t sell your data, use it for advertising, or use it to train AI
                    models for anyone else.
                </p>
            </>
        ),
    },
    {
        id: "your-responsibilities",
        title: "Your responsibilities",
        content: (
            <ul>
                <li>You have a lawful basis, such as consent, for the data you put into Culio and the messages you send.</li>
                <li>You give your customers the notices the law requires, including that you use Culio and AI to reply.</li>
                <li>You follow our <Link href="/legal/acceptable-use">Acceptable Use Policy</Link> and the rules of each messaging channel.</li>
            </ul>
        ),
    },
    {
        id: "confidentiality",
        title: "Confidentiality",
        content: (
            <p>
                Everyone at Culio who can access your data is bound by a duty of confidentiality and
                only gets the access they need to do their job.
            </p>
        ),
    },
    {
        id: "security",
        title: "Security measures",
        content: (
            <>
                <p>We protect your data with technical and organisational measures that include:</p>
                <ul>
                    <li>encryption in transit (TLS) and at rest, with messaging credentials encrypted separately;</li>
                    <li>role-based access inside each workspace, and an activity log of changes;</li>
                    <li>least-privilege access to production systems for our staff;</li>
                    <li>backups and infrastructure run by established providers;</li>
                    <li>regular review of these measures as Culio and the threats to it change.</li>
                </ul>
            </>
        ),
    },
    {
        id: "subprocessors",
        title: "Subprocessors",
        content: (
            <>
                <p>
                    You authorise us to use the subprocessors listed on our{" "}
                    <Link href="/legal/subprocessors">Subprocessors</Link> page. We have written
                    agreements with each of them that protect your data at least as well as this DPA,
                    and we remain responsible for their work.
                </p>
                <p>
                    We&apos;ll post changes at least 30 days before a new subprocessor starts
                    processing your data. If you object on reasonable data protection grounds, tell
                    us within that time. If we can&apos;t resolve it, you may end the affected part
                    of the service and get a refund of any prepaid fees for it.
                </p>
            </>
        ),
    },
    {
        id: "transfers",
        title: "International transfers",
        content: (
            <p>
                Some subprocessors process data outside your country, including in the United States.
                Where the law requires it, we put appropriate safeguards in place for those transfers,
                such as standard contractual clauses.
            </p>
        ),
    },
    {
        id: "assistance",
        title: "Helping you with requests and breaches",
        content: (
            <>
                <p>
                    <strong>Data subject requests.</strong> Culio lets you export, correct and delete
                    contacts yourself. If a request comes to us directly, we&apos;ll pass it to you
                    and help where we reasonably can.
                </p>
                <p>
                    <strong>Personal data breaches.</strong> We&apos;ll tell you without undue delay,
                    and within 72 hours, after we become aware of a breach affecting your data. We&apos;ll
                    share what we know, what we&apos;re doing about it, and update you as we learn more.
                </p>
                <p>
                    <strong>Assessments.</strong> We&apos;ll give you reasonable information to help with
                    data protection impact assessments and consultations with regulators.
                </p>
            </>
        ),
    },
    {
        id: "deletion",
        title: "Deletion and return of data",
        content: (
            <p>
                You can export your contacts at any time. When your account closes, we delete your
                workspace data within 30 days, and remove it from backups within a further 60 days,
                unless the law requires us to keep it.
            </p>
        ),
    },
    {
        id: "audits",
        title: "Audits",
        content: (
            <p>
                We&apos;ll answer reasonable written questions about how we protect your data, once a
                year or after a breach. If the law or a regulator requires an audit, we&apos;ll agree
                its scope, timing and confidentiality with you in advance.
            </p>
        ),
    },
    {
        id: "liability",
        title: "Liability and term",
        content: (
            <p>
                Each party&apos;s liability under this DPA is subject to the limits in your customer
                agreement. This DPA lasts as long as we process personal data for you.
            </p>
        ),
    },
    {
        id: "signed-copy",
        title: "Getting a signed copy",
        content: (
            <p>
                This DPA applies automatically when you use Culio, so you don&apos;t need to sign
                anything. If your business needs a countersigned copy, email{" "}
                <a href={`mailto:${LEGAL_EMAIL}?subject=Signed%20DPA%20request`}>{LEGAL_EMAIL}</a> with
                your business name and workspace.
            </p>
        ),
    },
]

export default function DpaPage() {
    return (
        <LegalDocument
            slug="dpa"
            intro={<p>How we process your customers&apos; personal data on your behalf when you use Culio, and the commitments we make to protect it.</p>}
            sections={sections}
        />
    )
}
