import type { Metadata } from "next"

import { LegalDocument } from "@/components/legal/legal-document"
import { termsSections } from "@/components/legal/terms-content"

export const metadata: Metadata = {
    title: "Terms and Conditions | Culio",
    description: "The terms that apply when you use culio.co, request early access or book a demo with Culio.",
    alternates: { canonical: "/legal/terms" },
}

const TermsPage = () => {
    return (
        <LegalDocument
            slug="terms"
            intro={
                <p>
                    The rules for using the Culio website and early access programme, and the limits of
                    our responsibility. Please read them carefully.
                </p>
            }
            sections={termsSections}
        />
    )
}

export default TermsPage
