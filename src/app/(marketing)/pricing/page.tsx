import type { Metadata } from "next"

import PricingFaq from "./pricing-faq"
import PublicPricing from "./public-pricing"

export const metadata: Metadata = {
    title: "Pricing | Culio",
    description: "Compare Culio's free trial, Core, and Enterprise plans for customer conversations and automation.",
    alternates: { canonical: "/pricing" },
}

export default function PricingPage() {
    return (
        <>
            <PublicPricing />
            <PricingFaq />
        </>
    )
}
