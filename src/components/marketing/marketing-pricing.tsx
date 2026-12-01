import { headers } from "next/headers"

import { displayCurrencyForCountry } from "@/lib/activation-currency"

import { PublicPricing } from "./public-pricing"

export async function MarketingPricing({ embedded = false }: { embedded?: boolean }) {
    const country = (await headers()).get("x-vercel-ip-country")
    return <PublicPricing initialCurrency={displayCurrencyForCountry(country)} embedded={embedded} />
}
