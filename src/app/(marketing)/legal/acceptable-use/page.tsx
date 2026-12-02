import type { Metadata } from "next"
import Link from "next/link"

import { LEGAL_EMAIL } from "@/components/legal/legal-docs"
import { LegalDocument, type LegalSection } from "@/components/legal/legal-document"

export const metadata: Metadata = {
    title: "Acceptable Use Policy | Culio",
    description: "What you can and can't do with Culio, including the rules for WhatsApp, SMS and Instagram messaging.",
    alternates: { canonical: "/legal/acceptable-use" },
}

const sections: LegalSection[] = [
    {
        id: "scope",
        title: "Who this policy applies to",
        content: (
            <>
                <p>
                    This policy applies to every business that uses Culio and to everyone in that
                    business&apos;s workspace, including the AI assistant you set up. It sits
                    alongside our <Link href="/legal/terms">Terms and Conditions</Link> and your
                    customer agreement.
                </p>
                <p>
                    You are responsible for how your workspace is used, including messages your AI
                    assistant sends on your behalf.
                </p>
            </>
        ),
    },
    {
        id: "consent",
        title: "Consent and opt-outs",
        content: (
            <>
                <p>Only message people who have agreed to hear from you. In particular, you must:</p>
                <ul>
                    <li>have a lawful basis, such as consent, before you add someone to a campaign;</li>
                    <li>
                        honour opt-outs straight away. Culio stops messages to anyone who replies
                        STOP or a similar word, and you must not work around this;
                    </li>
                    <li>keep a record of how and when each contact agreed to hear from you;</li>
                    <li>not upload bought, rented or scraped contact lists.</li>
                </ul>
            </>
        ),
    },
    {
        id: "channel-rules",
        title: "Channel rules",
        content: (
            <>
                <p>
                    Each channel Culio connects to has its own rules, and you must follow them as
                    well as this policy:
                </p>
                <ul>
                    <li>
                        <strong>WhatsApp:</strong> the WhatsApp Business Messaging Policy and Commerce
                        Policy, including template approval and the 24-hour customer service window.
                    </li>
                    <li>
                        <strong>Instagram:</strong> Meta&apos;s Platform Terms and Instagram Community
                        Guidelines.
                    </li>
                    <li>
                        <strong>SMS:</strong> the rules of the mobile networks and regulators in the
                        countries you send to, including sender ID registration and quiet hours.
                    </li>
                </ul>
                <p>
                    If Meta or a network restricts your number or account because of how you used
                    it, we can&apos;t lift that restriction for you.
                </p>
            </>
        ),
    },
    {
        id: "prohibited-content",
        title: "Content you can't send",
        content: (
            <>
                <p>Don&apos;t use Culio to send, store or ask your AI assistant to produce content that:</p>
                <ul>
                    <li>is illegal where you or your recipient are;</li>
                    <li>is spam, a chain message or a deceptive offer;</li>
                    <li>is phishing, or tries to collect passwords, card numbers or one-time codes;</li>
                    <li>harasses, threatens or discriminates against anyone;</li>
                    <li>sexualises minors, or is sexually explicit;</li>
                    <li>promotes violence, terrorism or self-harm;</li>
                    <li>infringes someone else&apos;s copyright, trademark or privacy;</li>
                    <li>
                        sells or promotes weapons, illegal drugs, gambling, adult services, or other
                        goods that WhatsApp&apos;s Commerce Policy forbids.
                    </li>
                </ul>
            </>
        ),
    },
    {
        id: "ai-assistant",
        title: "Using the AI assistant",
        content: (
            <>
                <p>The AI assistant answers on your behalf, so set it up responsibly:</p>
                <ul>
                    <li>give it accurate information about your business, prices and policies;</li>
                    <li>
                        don&apos;t tell it to pretend to be a person if a customer sincerely asks
                        whether they&apos;re talking to one;
                    </li>
                    <li>
                        don&apos;t use it to give medical, legal or financial advice that needs a
                        qualified professional;
                    </li>
                    <li>review conversations it hands over to your team and step in when needed.</li>
                </ul>
            </>
        ),
    },
    {
        id: "platform-abuse",
        title: "Protecting the platform",
        content: (
            <>
                <p>You must not:</p>
                <ul>
                    <li>try to access another workspace, account or data you aren&apos;t allowed to;</li>
                    <li>probe, scan or test our systems for weaknesses without our written permission;</li>
                    <li>overload Culio, or use our API beyond its published limits;</li>
                    <li>resell or share access to Culio outside your business without an agreement with us;</li>
                    <li>copy or reverse engineer Culio, except where the law allows it.</li>
                </ul>
                <p>
                    Found a security issue? Please tell us at{" "}
                    <a href={`mailto:${LEGAL_EMAIL}?subject=Security%20report`}>{LEGAL_EMAIL}</a> before
                    sharing it with anyone else.
                </p>
            </>
        ),
    },
    {
        id: "enforcement",
        title: "What happens if this policy is broken",
        content: (
            <>
                <p>
                    If we believe this policy has been broken, we may, depending on how serious it
                    is:
                </p>
                <ul>
                    <li>contact you and ask you to fix it;</li>
                    <li>remove content or pause a campaign or automation;</li>
                    <li>suspend a channel, a user or your whole workspace;</li>
                    <li>close your account, and report illegal activity to the authorities.</li>
                </ul>
                <p>
                    Where we can, we&apos;ll tell you first and give you a chance to respond. We may
                    act straight away if there is a risk of harm to people, to Culio or to our
                    standing with Meta and the mobile networks.
                </p>
            </>
        ),
    },
    {
        id: "report-abuse",
        title: "Reporting abuse",
        content: (
            <p>
                If you received a message sent through Culio that you think breaks this policy,
                email <a href={`mailto:${LEGAL_EMAIL}?subject=Report%20abuse`}>{LEGAL_EMAIL}</a> with
                the sender&apos;s number or business name and a screenshot if you have one. We look
                into every report.
            </p>
        ),
    },
    {
        id: "changes",
        title: "Changes to this policy",
        content: (
            <p>
                We may update this policy as the channels we support and their rules change. We will
                post the new version here and update the date at the top.
            </p>
        ),
    },
]

export default function AcceptableUsePage() {
    return (
        <LegalDocument
            slug="acceptable-use"
            intro={<p>The rules for what you can send and do with Culio, so customers keep trusting the messages they get from your business.</p>}
            sections={sections}
        />
    )
}
