import { LegalDocument, type LegalSection } from "@/components/legal/legal-document"
import { LEGAL_EMAIL } from "@/components/legal/legal-docs"
import type { Metadata } from "next"
import Link from "next/link"

export const metadata: Metadata = {
    title: "Privacy Policy | Culio",
    description:
        "How Culio collects, uses, shares and protects personal data submitted through culio.co.",
    alternates: { canonical: "/legal/privacy" },
}

const CONTACT_EMAIL = LEGAL_EMAIL

const sections: LegalSection[] = [
    {
        id: "who-we-are",
        title: "Who we are",
        content: (
            <>
                <p>
                    Culio is an AI customer communication platform that helps businesses talk to
                    their customers across WhatsApp, Instagram and their website. Culio is a product
                    of Bhyte Software (&quot;Culio&quot;, &quot;we&quot;, &quot;us&quot; or
                    &quot;our&quot;).
                </p>
                <p>
                    We are the data controller for the personal data described in this policy. You
                    can reach us about anything in this policy at{" "}
                    <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
                </p>
            </>
        ),
    },
    {
        id: "scope",
        title: "What this policy covers",
        content: (
            <>
                <p>
                    This policy applies to our website at culio.co, the early access form, our demo
                    booking flow, and any communication between you and us that follows from them.
                </p>
                <p>
                    When Culio launches, businesses that use the platform will process their own
                    customers&apos; data through it. That processing will be covered by a separate
                    customer agreement and data processing terms, not by this policy.
                </p>
            </>
        ),
    },
    {
        id: "data-we-collect",
        title: "Information we collect",
        content: (
            <>
                <p>
                    <strong>Information you give us.</strong> When you request early access, we
                    collect:
                </p>
                <ul>
                    <li>your first and last name;</li>
                    <li>your business name and business category;</li>
                    <li>your email address;</li>
                    <li>your mobile phone number, including country code;</li>
                    <li>
                        your consent to be contacted, and the date and time you gave it.
                    </li>
                </ul>
                <p>
                    If you email us or book a demo, we also collect what you choose to share, such
                    as your message, your preferred meeting time and anything you tell us about your
                    business.
                </p>
                <p>
                    <strong>Information collected automatically.</strong> When you visit the site,
                    we and our providers collect limited technical information such as pages
                    viewed, referring site, approximate location derived from your IP address,
                    device type and browser. Our analytics is designed to measure aggregate traffic
                    and does not build advertising profiles.
                </p>
                <p>
                    <strong>Cookies and similar technologies.</strong> We use strictly necessary
                    storage to run the site and to remember your cookie preferences. Measurement,
                    experience and marketing technologies are only used where you have allowed them
                    in our cookie banner. You can change your choice at any time through the cookie
                    settings on the site. Our <Link href="/legal/cookies">Cookie Policy</Link> lists
                    what we use.
                </p>
            </>
        ),
    },
    {
        id: "how-we-use-data",
        title: "How we use your information",
        content: (
            <>
                <p>We use your information to:</p>
                <ul>
                    <li>add you to our early access list and manage your place on it;</li>
                    <li>
                        contact you about early access, onboarding and demos by email, phone call,
                        SMS or WhatsApp, where you have agreed to this;
                    </li>
                    <li>
                        understand which kinds of businesses are interested in Culio so we can
                        prioritise what we build;
                    </li>
                    <li>schedule and run demos you book with us;</li>
                    <li>keep our website secure, prevent spam and abuse, and fix problems;</li>
                    <li>comply with our legal obligations and enforce our terms.</li>
                </ul>
                <p>
                    We do not sell your personal data, and we do not use it to make decisions that
                    produce legal or similarly significant effects about you through automated
                    means alone.
                </p>
            </>
        ),
    },
    {
        id: "legal-bases",
        title: "Our legal bases",
        content: (
            <>
                <p>Where data protection law requires a legal basis, we rely on:</p>
                <ul>
                    <li>
                        <strong>Consent</strong> for contacting you by email, phone, SMS and
                        WhatsApp about early access, and for non-essential cookies. You can withdraw
                        consent at any time.
                    </li>
                    <li>
                        <strong>Steps before entering into a contract</strong> when you ask us for a
                        demo or access to the product.
                    </li>
                    <li>
                        <strong>Legitimate interests</strong> in running, securing and improving our
                        website and understanding demand for Culio, where those interests are not
                        overridden by your rights.
                    </li>
                    <li>
                        <strong>Legal obligation</strong> where we must keep or disclose
                        information by law.
                    </li>
                </ul>
            </>
        ),
    },
    {
        id: "whatsapp",
        title: "WhatsApp and phone communication",
        content: (
            <>
                <p>
                    If you agree on the form, we may send you messages on WhatsApp using the
                    WhatsApp Business Platform provided by Meta. Those messages are also subject to
                    WhatsApp&apos;s own terms and privacy policy.
                </p>
                <p>
                    You can stop WhatsApp messages at any time by replying <strong>STOP</strong>,
                    by blocking our number, or by emailing us. Opting out of WhatsApp does not
                    remove you from the early access list unless you ask us to.
                </p>
            </>
        ),
    },
    {
        id: "sharing",
        title: "Who we share information with",
        content: (
            <>
                <p>
                    We share personal data only with service providers that help us run Culio, and
                    only as needed for the purposes in this policy. These include providers of:
                </p>
                <ul>
                    <li>website hosting and delivery;</li>
                    <li>database and backend infrastructure, where form submissions are stored;</li>
                    <li>privacy-friendly website analytics;</li>
                    <li>cookie consent management;</li>
                    <li>demo scheduling;</li>
                    <li>customer relationship management (CRM) and email;</li>
                    <li>WhatsApp Business messaging.</li>
                </ul>
                <p>
                    The providers that may process customer data inside the Culio platform are
                    listed on our <Link href="/legal/subprocessors">Subprocessors</Link> page.
                </p>
                <p>
                    These providers act on our instructions and are required to protect your data.
                    We may also disclose information if required by law, to protect the rights,
                    safety or property of Culio or others, or as part of a merger, acquisition or
                    sale of assets, in which case this policy will continue to apply to your data.
                </p>
            </>
        ),
    },
    {
        id: "international-transfers",
        title: "International transfers",
        content: (
            <p>
                Some of our providers store or process data outside the country where you live,
                including in the United States and the European Union. Where we transfer personal
                data internationally, we take steps required by applicable law to make sure it
                stays protected, such as contractual safeguards with our providers.
            </p>
        ),
    },
    {
        id: "retention",
        title: "How long we keep information",
        content: (
            <>
                <p>
                    We keep early access information until Culio launches and for up to 24 months
                    afterwards, or until you ask us to delete it, whichever comes first. If you
                    become a Culio customer, we keep your information for as long as your account
                    is active and as required by our customer agreement.
                </p>
                <p>
                    We keep a record of your consent and any opt-out for as long as needed to
                    respect your choice and to show that we have done so.
                </p>
            </>
        ),
    },
    {
        id: "security",
        title: "How we protect information",
        content: (
            <p>
                We use technical and organisational measures to protect personal data, including
                encryption in transit, access controls and reputable infrastructure providers. No
                method of transmission or storage is completely secure, so we cannot guarantee
                absolute security, but we work to protect your information and will notify you and
                the relevant authorities of a breach where the law requires.
            </p>
        ),
    },
    {
        id: "your-rights",
        title: "Your rights",
        content: (
            <>
                <p>
                    Depending on where you live, including under Ghana&apos;s Data Protection Act,
                    2012 (Act 843), you may have the right to:
                </p>
                <ul>
                    <li>ask whether we hold personal data about you and get a copy of it;</li>
                    <li>ask us to correct inaccurate or incomplete data;</li>
                    <li>ask us to delete your data;</li>
                    <li>object to or ask us to restrict certain processing;</li>
                    <li>withdraw consent at any time, without affecting earlier processing;</li>
                    <li>ask for your data in a portable format;</li>
                    <li>
                        complain to a data protection authority, such as the Data Protection
                        Commission of Ghana.
                    </li>
                </ul>
                <p>
                    To use any of these rights, email{" "}
                    <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. We may need to verify
                    your identity before acting on your request, and we will respond within the time
                    required by law.
                </p>
            </>
        ),
    },
    {
        id: "children",
        title: "Children",
        content: (
            <p>
                Culio is a service for businesses. Our website is not directed at children, and we
                do not knowingly collect personal data from anyone under 18. If you believe a child
                has given us personal data, contact us and we will delete it.
            </p>
        ),
    },
    {
        id: "changes",
        title: "Changes to this policy",
        content: (
            <p>
                We may update this policy as Culio develops. We will post the new version on this
                page and update the date at the top. If a change materially affects how we use
                personal data you have already given us, we will tell you by email or another
                appropriate channel before it takes effect.
            </p>
        ),
    },
    {
        id: "contact",
        title: "Contact us",
        content: (
            <p>
                Questions, requests or complaints about this policy or your personal data can be
                sent to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. You can also read
                our <Link href="/legal/terms">Terms and Conditions</Link>, and see how we use cookies in our{" "}
                <Link href="/legal/cookies">Cookie Policy</Link>.
            </p>
        ),
    },
]

const PrivacyPage = () => {
    return (
        <LegalDocument
            slug="privacy"
            intro={
                <p>
                    What personal data Culio collects when you visit our website or request access,
                    how we use it, who we share it with, and the choices and rights you have.
                </p>
            }
            sections={sections}
        />
    )
}

export default PrivacyPage
