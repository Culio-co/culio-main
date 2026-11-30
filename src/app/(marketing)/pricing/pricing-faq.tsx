"use client"

import { Accordion } from "@base-ui/react/accordion"
import { IconChevronDown, IconMessageCircleFilled } from "@tabler/icons-react"
import Link from "next/link"

import { MarketingDither } from "@/components/common/marketing-dither"
import { appHref } from "@/lib/site-urls"

import { TRIAL_DAYS } from "../../../../convex/lib/plans"

type FaqItem = {
    id: string
    question: string
    answer: string
    link?: { label: string; href: string }
}

const groups: { id: string; title: string; items: FaqItem[] }[] = [
    {
        id: "product",
        title: "Product",
        items: [
            {
                id: "about",
                question: "What is Culio?",
                answer: "Culio gives your team one place to answer customers, capture new leads, and follow up after a conversation.",
            },
            {
                id: "channels",
                question: "Which messaging channels does Culio support?",
                answer: "Core supports live conversations through WhatsApp Business and SMS. You can also share lead capture links on channels such as Instagram and Google Business Profile.",
            },
            {
                id: "team-inbox",
                question: "Can my team work from a shared inbox?",
                answer: "Yes. Core includes a shared inbox and five team seats so your team can handle customer conversations in the same workspace.",
            },
            {
                id: "lead-capture",
                question: "How can I capture new leads?",
                answer: "Use QR codes at your location, add a widget to your website, or share tracked links on your social profiles. Leads are added to your Culio workspace.",
            },
            {
                id: "automations",
                question: "Can I automate customer follow-ups?",
                answer: "Yes. You can set up automations for follow-ups, review requests, and referrals. Core supports up to ten active automations.",
            },
            {
                id: "analytics",
                question: "What can I track in Culio?",
                answer: "Conversation analytics are available in the free trial and Core. Enterprise also includes advanced reporting and response time tracking.",
            },
        ],
    },
    {
        id: "getting-started",
        title: "Getting started",
        items: [
            {
                id: "free-trial",
                question: "Can I try Culio for free?",
                answer: `Yes. The free trial lasts ${TRIAL_DAYS} days and requires no card.`,
            },
            {
                id: "trial-features",
                question: "What can I do during the free trial?",
                answer: "Try sample conversations in the demo inbox, test lead capture links, draft a campaign, and set up one active automation.",
            },
            {
                id: "live-messages",
                question: "When can I start sending live messages?",
                answer: "Choose Core and connect your WhatsApp Business or SMS channel to start messaging customers.",
            },
            {
                id: "start",
                question: "How do I get started?",
                answer: "Create an account and follow the workspace setup to start the free trial or choose Core.",
                link: { label: "Create an account", href: appHref("/sign-up") },
            },
            {
                id: "import",
                question: "Can I bring my existing contacts?",
                answer: "Yes. Open Contacts in your workspace and use Import to bring in your existing contact list.",
            },
            {
                id: "help",
                question: "Where can I get help setting up Culio?",
                answer: "Contact our team for help setting up your workspace, connecting a channel, or choosing a plan.",
                link: { label: "Contact us", href: "/contact" },
            },
        ],
    },
    {
        id: "billing",
        title: "Plans and billing",
        items: [
            {
                id: "core",
                question: "What’s included in Core?",
                answer: "Core includes live customer chats, five team seats, up to 10,000 contacts, targeted campaigns, and ten active automations.",
                link: { label: "Compare plans", href: "/pricing#plans" },
            },
            {
                id: "terms",
                question: "How do the billing periods work?",
                answer: "Core is available monthly, yearly, or for five years. The price shown is the total for the billing period you select.",
            },
            {
                id: "mobile-money",
                question: "Can I pay with mobile money?",
                answer: "Yes. Mobile Money (MoMo) is available for Core payments in Ghana.",
            },
            {
                id: "sms-credits",
                question: "How do SMS credits work?",
                answer: "Live SMS uses credits. Contact Culio for current credit pack pricing.",
            },
            {
                id: "enterprise",
                question: "What’s included in Enterprise?",
                answer: "Enterprise adds multi-location management, branch routing, custom roles, API access, and advanced reporting. Pricing is tailored to your business.",
                link: { label: "Contact sales", href: "/contact" },
            },
            {
                id: "billing-owner",
                question: "Who can manage billing?",
                answer: "The workspace owner can make changes from Billing in the Culio dashboard.",
            },
        ],
    },
]

export default function PricingFaq() {
    return (
        <section id="faq" aria-labelledby="faq-title" className="scroll-mt-18 border-t border-dashed border-border">
            <div className="mx-auto w-full max-w-240 border-x border-dashed border-border 2xl:max-w-260">
                <header className="relative isolate grid min-h-64 content-start gap-7 overflow-hidden border-b border-dashed border-border bg-background px-5 pt-10 pb-14 sm:px-8 md:min-h-74 md:grid-cols-[44%_minmax(0,1fr)] md:gap-0 md:px-0 md:pt-17">
                    <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 -z-10 w-full mask-[linear-gradient(to_bottom,black_50%,transparent_78%)] md:w-3/5 md:mask-intersect md:mask-[linear-gradient(to_right,transparent,black_58%),linear-gradient(to_bottom,black_58%,transparent_78%)]">
                        <MarketingDither className="opacity-15" />
                    </div>
                    <div className="flex w-fit items-center gap-2.5 self-start border-b border-dashed border-border pb-3 text-sm font-medium md:ml-8 md:mt-2 lg:ml-12">
                        <span aria-hidden="true" className="font-mono text-xs text-muted-foreground">{"//"}</span>
                        <IconMessageCircleFilled aria-hidden="true" className="size-5 shrink-0 text-primary" />
                        FAQ
                    </div>
                    <div className="min-w-0 md:px-8 lg:px-12">
                        <h2 id="faq-title"
                            className="text-4xl md:text-5xl font-medium tracking-tight text-balance"
                        >
                            Frequently
                            <br />
                            {"asked "}
                            <span className="text-primary">questions</span>
                        </h2>
                        <p className="mt-4 max-w-72 text-sm text-muted-foreground md:text-base">
                            Get to know Culio, from trying your first conversation to choosing a plan.
                        </p>
                    </div>
                </header>

                {groups.map(({ id, title, items }) => (
                    <section key={id} aria-labelledby={`faq-${id}-title`} className="grid border-b border-dashed border-border last:border-b-0 md:grid-cols-[44%_minmax(0,1fr)]">
                        <div className="sticky top-17 z-10 self-start border-b border-dashed border-border bg-muted px-5 py-4 sm:px-8 md:static md:self-stretch md:border-r md:border-b-0 md:bg-background md:p-0">
                            <h3 id={`faq-${id}-title`} className="text-base font-medium tracking-tight md:sticky md:top-17 md:bg-background md:px-8 md:py-5 md:text-lg lg:px-12">
                                {title}
                            </h3>
                        </div>
                        <Accordion.Root className="min-w-0 bg-background">
                            {items.map(({ id, question, answer, link }) => (
                                <Accordion.Item key={id} value={id} className="border-b border-dashed border-border last:border-b-0">
                                    <Accordion.Header render={<h4 />}>
                                        <Accordion.Trigger className="group relative flex min-h-16 w-full scroll-mt-32 cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-sm leading-snug font-medium hover:bg-muted/70 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:px-8 sm:text-base md:scroll-mt-22 lg:px-12">
                                            <span>{question}</span>
                                            <IconChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-out group-aria-expanded:rotate-180 motion-reduce:transition-none" />
                                        </Accordion.Trigger>
                                    </Accordion.Header>
                                    <Accordion.Panel className="h-(--accordion-panel-height) overflow-hidden transition-[height] duration-250 ease-out data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none">
                                        <p className="max-w-xl px-5 pt-1 pb-5 text-sm leading-relaxed text-muted-foreground sm:px-8 lg:px-12">
                                            {answer}
                                            {link && (
                                                <>
                                                    {" "}
                                                    <Link href={link.href} className="rounded-xs font-medium text-primary underline decoration-primary/40 underline-offset-3 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                                                        {link.label}
                                                    </Link>
                                                </>
                                            )}
                                        </p>
                                    </Accordion.Panel>
                                </Accordion.Item>
                            ))}
                        </Accordion.Root>
                    </section>
                ))}
            </div>
        </section>
    )
}
