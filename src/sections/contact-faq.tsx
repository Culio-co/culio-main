"use client"

import { FaqSection, type FaqGroup } from "@/components/marketing/faq-section"
import { appHref } from "@/lib/site-urls"

import { TRIAL_DAYS } from "../../convex/lib/plans"

// Contact page questions: reaching the team and what to expect. The home page and /pricing keep the product and billing ones.
const groups: FaqGroup[] = [
    {
        id: "reaching-us",
        title: "Reaching the team",
        items: [
            {
                id: "who-replies",
                question: "Who reads my message?",
                answer: "A person on the Culio team, not a bot. We reply by email or phone using the details you leave in the form.",
            },
            {
                id: "call",
                question: "Can I talk to someone instead of writing?",
                answer: "Yes. Use Book Demo at the top of any page to pick a time that suits you. We'll show you Culio and help you connect WhatsApp.",
            },
            {
                id: "what-to-include",
                question: "What should I put in my message?",
                answer: "Tell us what your business does, how customers reach you today, and what you'd like Culio to handle. It helps us give you a useful answer the first time.",
            },
        ],
    },
    {
        id: "before",
        title: "Before you get in touch",
        items: [
            {
                id: "trial",
                question: "Can I try Culio before talking to anyone?",
                answer: `Yes. The free trial lasts ${TRIAL_DAYS} days and needs no card, and you can test everything on a demo channel first.`,
                link: { label: "Start for free", href: appHref("/sign-up") },
            },
            {
                id: "enterprise",
                question: "Do you offer plans for larger teams?",
                answer: "Yes. Enterprise is priced for your business. Tell us how many people and locations you have and which channels you use, and we'll put together a plan.",
                link: { label: "Compare plans", href: "/pricing" },
            },
            {
                id: "whatsapp-help",
                question: "Can you help me set up WhatsApp?",
                answer: "Yes. Culio walks you through connecting your Meta Business account, and in most cases you can keep the number your customers already message. If you get stuck, send us a message or book a demo.",
            },
        ],
    },
]

export function ContactFaq() {
    return <FaqSection groups={groups} description="How to reach us, what to expect, and what you can do before you write." />
}
