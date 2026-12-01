import type { Metadata } from "next"

import { MarketingPricing } from "@/components/marketing/marketing-pricing"

import PricingFaq from "./pricing-faq"

export const metadata: Metadata = {
    title: "Pricing | Culio",
    description: "Compare Culio's free trial, Core, and Enterprise plans for customer conversations and automation.",
    alternates: { canonical: "/pricing" },
}

export default function PricingPage() {
    return (
        <>
            <MarketingPricing />
            <PricingFaq />
        </>
    )
}
