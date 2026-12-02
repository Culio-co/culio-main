import type { Metadata } from "next"

import { LEGAL_EMAIL } from "@/components/legal/legal-docs"
import { LegalDocument, LegalTable, type LegalSection } from "@/components/legal/legal-document"

export const metadata: Metadata = {
    title: "Service Level Agreement | Culio",
    description: "Culio's uptime commitment for paid plans, how it's measured, and the service credits if we miss it.",
    alternates: { canonical: "/legal/sla" },
}

const sections: LegalSection[] = [
    {
        id: "commitment",
        title: "Our commitment",
        content: (
            <>
                <p>
                    On every paid plan, Culio will be available at least <strong>99.9%</strong> of
                    the time in each calendar month. That allows for about 43 minutes of downtime a
                    month.
                </p>
                <p>
                    This SLA forms part of your customer agreement. It doesn&apos;t apply to free
                    trials.
                </p>
            </>
        ),
    },
    {
        id: "definitions",
        title: "How we measure it",
        content: (
            <>
                <p>
                    <strong>Downtime</strong> is any period of at least five consecutive minutes when
                    the Culio app or API fails to respond, or more than 5% of requests to it fail
                    because of a problem on our side, and the AI assistant can&apos;t receive or reply
                    to incoming messages.
                </p>
                <p>
                    <strong>Monthly uptime</strong> is the total minutes in the month, minus downtime,
                    divided by the total minutes in the month. Excluded events (section 3) don&apos;t
                    count as downtime.
                </p>
            </>
        ),
    },
    {
        id: "exclusions",
        title: "What isn't covered",
        content: (
            <>
                <p>Downtime caused by any of the following doesn&apos;t count against the commitment:</p>
                <ul>
                    <li>
                        scheduled maintenance we announce at least 48 hours ahead, kept to no more than
                        four hours a month and outside 08:00 to 20:00 GMT on weekdays;
                    </li>
                    <li>
                        outages at WhatsApp, Instagram, mobile networks or other channels Culio
                        connects to, which are outside our control;
                    </li>
                    <li>your own systems, internet connection, or integrations you configure;</li>
                    <li>suspension under our Acceptable Use Policy or for unpaid invoices;</li>
                    <li>events beyond our reasonable control, such as natural disasters or widespread internet failures.</li>
                </ul>
            </>
        ),
    },
    {
        id: "service-credits",
        title: "Service credits",
        content: (
            <>
                <p>If we miss the commitment, you get a credit on that month&apos;s subscription fee:</p>
                <LegalTable
                    caption="Service credits by monthly uptime"
                    head={["Monthly uptime", "Credit"]}
                    rows={[
                        ["Below 99.9% but at least 99.0%", "10% of the monthly fee"],
                        ["Below 99.0% but at least 95.0%", "25% of the monthly fee"],
                        ["Below 95.0%", "50% of the monthly fee"],
                    ]}
                />
                <p>
                    For annual and multi-year plans, the monthly fee is the amount you paid divided by
                    the number of months it covers. Credits are applied to your next payment or added
                    as extra time on prepaid plans. They aren&apos;t paid out in cash.
                </p>
            </>
        ),
    },
    {
        id: "claiming",
        title: "How to claim a credit",
        content: (
            <>
                <p>
                    Email <a href={`mailto:${LEGAL_EMAIL}?subject=SLA%20credit%20request`}>{LEGAL_EMAIL}</a>{" "}
                    within 30 days of the end of the month the downtime happened in. Include:
                </p>
                <ul>
                    <li>your business name and the email address on your account;</li>
                    <li>the dates and times you were affected;</li>
                    <li>what wasn&apos;t working, with screenshots if you have them.</li>
                </ul>
                <p>
                    We&apos;ll check your claim against our monitoring and reply within 10 business
                    days. Credits are your only remedy for missing this commitment.
                </p>
            </>
        ),
    },
    {
        id: "support",
        title: "Support response times",
        content: (
            <>
                <p>When you contact us, we aim to make a first response within these times:</p>
                <LegalTable
                    caption="Support response targets"
                    head={["Priority", "Example", "First response"]}
                    rows={[
                        ["Urgent", "Culio is down, or no messages are being received", "4 business hours"],
                        ["High", "A key feature isn't working and there's no workaround", "1 business day"],
                        ["Normal", "Questions, setup help and minor issues", "2 business days"],
                    ]}
                />
                <p>
                    Business hours are 08:00 to 18:00 GMT, Monday to Friday, excluding public holidays in
                    Ghana. Response times are targets and aren&apos;t eligible for credits.
                </p>
            </>
        ),
    },
    {
        id: "incidents",
        title: "During an incident",
        content: (
            <p>
                When there&apos;s an outage, we&apos;ll post updates in the app and email workspace
                owners if it lasts more than 30 minutes. After a major incident, we&apos;ll share a
                short summary of what happened and what we&apos;re changing.
            </p>
        ),
    },
    {
        id: "changes",
        title: "Changes to this SLA",
        content: (
            <p>
                We may update this SLA, but we won&apos;t reduce the commitment or the credits during
                a billing period you&apos;ve already paid for. Changes are posted here with a new
                date at the top.
            </p>
        ),
    },
]

export default function SlaPage() {
    return (
        <LegalDocument
            slug="sla"
            intro={<p>Our uptime commitment for paid plans, how we measure it, and what you get back if we fall short.</p>}
            sections={sections}
        />
    )
}
