import type { Metadata } from "next"

import { MarketingProgressiveBlur } from "@/components/common/marketing-progressive-blur"
import { MarketingThemeShell } from "@/components/common/marketing-theme-toggle"
import { Coil404 } from "@/components/marketing/coil-404"
import Footer from "@/sections/footer"
import Navigation from "@/sections/navigation"

export const metadata: Metadata = {
    title: "Page not found | Culio",
}

/** Unmatched URLs sit outside the (marketing) group, so this repeats its nav and footer. */
export default function NotFound() {
    return (
        <MarketingThemeShell>
            <Navigation />
            <main className="flex min-h-[calc(100vh-96px)] flex-col md:min-h-[calc(100vh-112px)]">
                <Coil404 />
            </main>
            <Footer />
            <MarketingProgressiveBlur />
        </MarketingThemeShell>
    )
}
