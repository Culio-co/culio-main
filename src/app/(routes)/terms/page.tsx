import { LegalPage } from "@/components/common/legal-page"
import type { Metadata } from "next"
import { termsSections, termsUpdated } from "@/components/common/terms-content"

export const metadata: Metadata = {
    title: "Terms and Conditions - Culio",
    description:
        "The terms that apply when you use culio.co, request early access or book a demo with Culio.",
    alternates: { canonical: "/terms" },
}

const TermsPage = () => {
    return (
        <LegalPage
            badge="Legal"
            title="Terms and Conditions"
            lastUpdated={termsUpdated}
            intro={
                <p>
                    Please read these Terms carefully. They explain the rules for using the Culio
                    website and early access programme, and the limits of our responsibility.
                </p>
            }
            sections={termsSections}
        />
    )
}

export default TermsPage
