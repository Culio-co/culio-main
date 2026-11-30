"use client"

import { FaqSection, type FaqGroup } from "@/components/marketing/faq-section"
import { appHref } from "@/lib/site-urls"

import { TRIAL_DAYS } from "../../../../convex/lib/plans"

const groups: FaqGroup[] = [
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
    return <FaqSection groups={groups} description="Get to know Culio, from trying your first conversation to choosing a plan." />
}
