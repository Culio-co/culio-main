import type { Metadata } from "next"

import Contact from "@/sections/contact"
import { ContactFaq } from "@/sections/contact-faq"
import { Industries } from "@/sections/industries"

export const metadata: Metadata = {
    title: "Contact | Culio",
    description: "Talk to the Culio team about plans, setup, or connecting WhatsApp, or book a setup call.",
    alternates: { canonical: "/contact" },
}

const ContactPage = () => {
    return (
        <div className="w-screen overflow-x-clip">
            {/* The hero fills the first screen with the industries strip at its foot, so the strip shows without scrolling, clear of the bottom blur. */}
            <div className="flex flex-col lg:min-h-[calc(100dvh-104px-5rem)]">
                <Contact />
                <Industries />
            </div>
            <ContactFaq />
        </div>
    )
}

export default ContactPage
