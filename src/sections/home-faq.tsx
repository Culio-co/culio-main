"use client";

import { FaqSection, type FaqGroup } from "@/components/marketing/faq-section";
import { appHref } from "@/lib/site-urls";
import { TRIAL_DAYS } from "../../convex/lib/plans";

// Home page questions: what Culio is, getting set up, and messaging rules. /pricing keeps the billing ones.
const groups: FaqGroup[] = [
    {
        id: "about",
        title: "About Culio",
        items: [
            {
                id: "what",
                question: "What does Culio do?",
                answer: "Culio answers your WhatsApp and SMS enquiries, books appointments, and sends follow-ups and campaigns, all from one shared inbox.",
            },
            {
                id: "ai",
                question: "How does the AI know my prices and hours?",
                answer: "You add your services, prices and opening hours during setup. Culio answers from those, and says so when it doesn't know something.",
            },
            {
                id: "handoff",
                question: "What happens when the AI can't answer?",
                answer: "It hands the chat to your team with a summary, and the conversation shows up in the inbox as waiting.",
            },
            {
                id: "who",
                question: "Who is Culio for?",
                answer: "Any business that runs on bookings and enquiries, from salons, restaurants and clinics to estate agents, gyms, schools and home services.",
            },
        ],
    },
    {
        id: "setup",
        title: "Getting set up",
        items: [
            {
                id: "whatsapp",
                question: "Do I need a WhatsApp Business account?",
                answer: "You connect WhatsApp through your Meta Business account. If you don't have one yet, Culio walks you through it, and you can try everything on a demo channel first.",
            },
            {
                id: "number",
                question: "Can I keep my current phone number?",
                answer: "Yes, in most cases you can connect the number your customers already message. Setup checks it for you.",
            },
            {
                id: "time",
                question: "How long does setup take?",
                answer: `Most businesses are answering customers in under an hour. The free trial lasts ${TRIAL_DAYS} days and needs no card.`,
                link: { label: "Start for free", href: appHref("/sign-up") },
            },
            {
                id: "team",
                question: "Can my whole team use it?",
                answer: "Yes. Everyone works from one shared inbox, with roles for owners, admins, marketers and agents.",
            },
        ],
    },
    {
        id: "messaging",
        title: "Messaging and consent",
        items: [
            {
                id: "consent",
                question: "Can I message any customer I have a number for?",
                answer: "Only customers who agreed to hear from you get marketing messages. Culio leaves out anyone without consent, and STOP replies opt people out on their own.",
            },
            {
                id: "sms",
                question: "How does SMS work alongside WhatsApp?",
                answer: "Send on WhatsApp first and fall back to SMS for customers who don't use it. SMS uses credits, and you see the cost before you send.",
            },
            {
                id: "import",
                question: "Can I bring my existing customer list?",
                answer: "Yes. Import a CSV, map the columns, and Culio flags duplicates and missing consent before anything is added.",
            },
        ],
    },
];

export function HomeFaq() {
    return <FaqSection groups={groups} description="What Culio does, how setup works, and the rules it follows for you." />;
}
