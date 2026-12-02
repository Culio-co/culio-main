import { QrCodeIcon } from "@phosphor-icons/react/ssr"
import {
    IconBrandInstagramFilled,
    IconBrandWhatsappFilled,
    IconChartPieFilled,
    IconClockFilled,
    IconLinkFilled,
    IconMessageFilled,
    IconQrcode,
    IconRepeat,
    IconShieldFilled,
    IconTagFilled,
    IconUsers,
    IconWorldFilled,
} from "@tabler/icons-react"
import { createElement } from "react"

import type { TopicSection } from "./types"

/** Tabler has no filled QR code, so the page icon uses Phosphor's in its fill weight. */
function QrCodeFilled({ className }: { className?: string }) {
    return createElement(QrCodeIcon, { className, weight: "fill" })
}

/* Channels under /channels/[slug]. Capture links open a WhatsApp or SMS chat; none are live chat widgets. */

export const channels: TopicSection = {
    base: "/channels",
    kind: "Channel",
    topics: [
        {
            slug: "whatsapp",
            name: "WhatsApp Business",
            icon: IconBrandWhatsappFilled,
            title: "WhatsApp for your business,",
            accent: "shared by your team",
            description: "Connect your own business number and handle every WhatsApp conversation, campaign and reminder from Culio.",
            highlights: [
                { icon: IconUsers, title: "One number, whole team", body: "Everyone replies from the same business number in the shared inbox." },
                { icon: IconClockFilled, title: "The 24-hour window, handled", body: "Culio shows when you can reply freely and when you need an approved template." },
                { icon: IconRepeat, title: "Templates and quick replies", body: "Send approved templates with buttons like Book now, and fall back to SMS when needed." },
            ],
            steps: [
                { title: "Connect your number", body: "Link your business number through Meta's signup. You need a verified Meta Business account." },
                { title: "Get templates approved", body: "Submit marketing and utility templates for Meta's review." },
                { title: "Start messaging", body: "Reply in the inbox and send campaigns and automations." },
            ],
            plan: "Live WhatsApp comes with Core and Enterprise; the free trial uses a demo channel.",
            faqs: [
                { id: "wa-number", question: "Can I keep my current number?", answer: "You connect a number registered to WhatsApp Business through Meta. Our team can help you set it up on a call." },
                { id: "wa-optout", question: "How are opt-outs handled?", answer: "Replies like STOP or UNSUBSCRIBE opt the customer out of marketing messages, with a confirmation sent back." },
                { id: "wa-meta", question: "Do I need a Meta Business account?", answer: "Yes. You connect your number through Meta's signup, which needs a verified Meta Business account. You can try Culio on a demo channel first." },
                { id: "wa-window", question: "What is the 24-hour window?", answer: "WhatsApp lets you reply freely for 24 hours after a customer's last message. After that you need an approved template, and Culio shows which applies on each thread." },
                { id: "wa-buttons", question: "Can templates have buttons?", answer: "Yes. Add quick reply buttons, a link button or a call button to a template." },
            ],
        },
        {
            slug: "sms",
            name: "SMS",
            icon: IconMessageFilled,
            title: "Reach customers",
            accent: "without WhatsApp",
            description: "Send SMS from the same inbox, campaigns and automations as WhatsApp, or use it as a fallback when WhatsApp doesn't get through.",
            highlights: [
                { icon: IconRepeat, title: "Fallback that just works", body: "Send on WhatsApp first and fall back to SMS after a delay." },
                { icon: IconShieldFilled, title: "Opt-out wording checked", body: "Marketing SMS must include STOP or unsubscribe wording before a campaign can launch." },
                { icon: IconUsers, title: "Same inbox", body: "SMS replies land next to WhatsApp chats, so your team works from one list." },
            ],
            steps: [
                { title: "Add SMS to your workspace", body: "Turn on the SMS channel alongside WhatsApp." },
                { title: "Write a short version", body: "Templates can have a shorter SMS body next to the WhatsApp one." },
                { title: "Send or fall back", body: "Pick SMS only, or use it as WhatsApp's fallback." },
            ],
            plan: "Live SMS comes with Core and Enterprise.",
            faqs: [
                { id: "sms-approval", question: "Do SMS templates need approval?", answer: "No. Only WhatsApp templates go through Meta's review." },
                { id: "sms-cost", question: "How is SMS charged?", answer: "SMS uses credits on top of your plan. Talk to us for current rates in your country." },
                { id: "sms-fallback", question: "How does SMS fallback work?", answer: "Choose WhatsApp first, then SMS. If the WhatsApp message fails or isn't delivered within the delay you set, Culio sends the SMS." },
                { id: "sms-only", question: "Can I use SMS without WhatsApp?", answer: "Yes. Pick SMS only for a campaign or automation to reach customers who don't use WhatsApp." },
                { id: "sms-wording", question: "Do marketing messages need opt-out wording?", answer: "Yes. A marketing SMS campaign can't launch until the message includes STOP or unsubscribe wording." },
            ],
        },
        {
            slug: "website-widget",
            name: "Website widget",
            icon: IconWorldFilled,
            title: "Turn website visitors",
            accent: "into WhatsApp chats",
            description: "Add a chat button to your website. Visitors tap it to open a WhatsApp conversation with you, and Culio records where they came from.",
            highlights: [
                { icon: IconLinkFilled, title: "One line of code", body: "Paste a script tag and a WhatsApp button appears on every page." },
                { icon: IconTagFilled, title: "Tagged at the source", body: "New leads from the widget are tagged and can be assigned automatically." },
                { icon: IconChartPieFilled, title: "Tracked", body: "See how many conversations your website brings in." },
            ],
            steps: [
                { title: "Create a website link", body: "Set the opening message, tags and who gets the lead." },
                { title: "Add the snippet", body: "Paste it into your site's code or site builder." },
                { title: "Reply in the inbox", body: "Visitors who tap it arrive as WhatsApp conversations." },
            ],
            faqs: [
                { id: "widget-livechat", question: "Is it a live chat window on my site?", answer: "No. The button opens WhatsApp with a pre-filled message, so the conversation continues in the customer's WhatsApp." },
                { id: "widget-form", question: "What if visitors prefer a form?", answer: "Enterprise includes a website form integration that sends submissions to your inbox as leads." },
                { id: "widget-install", question: "How do I add it to my site?", answer: "Copy the script tag from Culio and paste it into your site's code, or into the custom code settings of your site builder." },
                { id: "widget-message", question: "Can I choose the message visitors send?", answer: "Yes. Each website link has its own opening message, tags and the teammate who gets the lead." },
                { id: "widget-plan", question: "Which plans include the widget?", answer: "Every plan. On the free trial it opens a demo channel; live chats need Core or Enterprise." },
            ],
        },
        {
            slug: "instagram",
            name: "Instagram links",
            icon: IconBrandInstagramFilled,
            title: "From Instagram bio",
            accent: "to a real conversation",
            description: "Put a tracked Culio link in your Instagram bio and stories. Followers tap it to start a WhatsApp chat with your business.",
            highlights: [
                { icon: IconLinkFilled, title: "A link for your bio", body: "One short link opens WhatsApp with a pre-filled message." },
                { icon: IconTagFilled, title: "Know it came from Instagram", body: "Leads are tagged with the source so you can follow up the right way." },
                { icon: IconChartPieFilled, title: "Count every tap", body: "See taps and new leads from Instagram in your analytics." },
            ],
            steps: [
                { title: "Create an Instagram link", body: "Choose the opening message and tags." },
                { title: "Add it to your bio", body: "Use it in stories and highlights too." },
                { title: "Follow up", body: "New chats arrive in the shared inbox." },
            ],
            faqs: [
                { id: "ig-dms", question: "Does Culio read my Instagram DMs?", answer: "No. Culio gives you a tracked link that moves the conversation to WhatsApp. It doesn't connect to the Instagram inbox." },
                { id: "ig-google", question: "Can I do the same for Google?", answer: "Yes. Create a link for your Google Business Profile the same way." },
                { id: "ig-several", question: "Can I use different links for my bio and stories?", answer: "Yes. Make a link for each and compare taps and leads in analytics." },
                { id: "ig-assign", question: "Can Instagram leads be assigned automatically?", answer: "Yes. Each link can tag the contact, assign the chat to a teammate and set the branch." },
                { id: "ig-automation", question: "Can new Instagram leads get an automatic reply?", answer: "Yes. Start an automation when the link is used to send a welcome message and ask your first questions." },
            ],
        },
        {
            slug: "qr-codes",
            name: "QR codes and links",
            icon: QrCodeFilled,
            title: "Scan to chat,",
            accent: "then follow up",
            description: "Print a QR code for your counter, menu or van. Customers scan it to start a WhatsApp or SMS chat, and Culio logs every scan.",
            highlights: [
                { icon: IconQrcode, title: "QR codes and short links", body: "Each one opens WhatsApp or SMS with a message ready to send." },
                { icon: IconTagFilled, title: "Tag, assign and route", body: "Scans can tag the contact, assign the chat and set the branch." },
                { icon: IconChartPieFilled, title: "See which ones work", body: "Compare scans and leads for each code in your analytics." },
            ],
            steps: [
                { title: "Create a code", body: "Pick WhatsApp or SMS and write the opening message." },
                { title: "Print or share it", body: "Download the QR code or copy the short link." },
                { title: "Start an automation", body: "Trigger a welcome flow when someone scans." },
            ],
            plan: "QR codes and links are on every plan. Live chats from a scan need Core or Enterprise.",
            faqs: [
                { id: "qr-many", question: "Can I make a different code for each place?", answer: "Yes. Make one per location, flyer or campaign and compare them." },
                { id: "qr-automation", question: "Can a scan start a follow-up?", answer: "Yes. Automations can trigger when a QR code or link is used." },
                { id: "qr-format", question: "Which file formats can I download?", answer: "PNG and SVG. SVG stays sharp at any size, so use it for print." },
                { id: "qr-sms", question: "Can a QR code open SMS instead of WhatsApp?", answer: "Yes. Choose WhatsApp or SMS when you create the code, then write the message customers send." },
                { id: "qr-tags", question: "Can a scan tag the customer?", answer: "Yes. Each code can add tags, assign the chat to a teammate and set the branch." },
            ],
        },
    ],
}
