import type { Metadata } from "next"
import { requireVerifiedUser } from "@/lib/require-verified-user"

// Placeholder (A0.4) until the module lands; renders inside Agent B's dashboard layout once it exists.
export const metadata: Metadata = { title: "Integrations · Culio", robots: { index: false, follow: false } }

export default async function Page() {
    await requireVerifiedUser()
    return (
        <main className="mx-auto w-full max-w-5xl px-4 py-10 select-text sm:px-6">
            <h1 className="text-2xl font-semibold tracking-tight">Integrations</h1>
            <p className="mt-1 text-sm text-muted-foreground">Bring in leads from your website, Instagram and more.</p>
            <p className="mt-6 rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">Coming soon.</p>
        </main>
    )
}
