import { requireVerifiedUser } from "@/lib/require-verified-user"
import { Home } from "@/components/dashboard/home/home"
import PlanWelcome from "@/components/onboarding/plan-welcome"
import { fetchAuthQuery } from "@/lib/auth-server"
import { api } from "../../../convex/_generated/api"
import { parseCheckoutReference } from "../../../convex/lib/checkoutReturn"

export default async function Page({ searchParams }: { searchParams: Promise<{ welcome?: string | string[] }> }) {
    const { welcome } = await searchParams
    const reference = parseCheckoutReference(typeof welcome === "string" ? welcome : undefined)
    if (!reference) return <Home />
    await requireVerifiedUser()
    const [billing, confirmed] = await Promise.all([
        fetchAuthQuery(api.billing.getMine, {}),
        fetchAuthQuery(api.billing.checkoutConfirmation, { reference }),
    ])
    return (
        <>
            <Home />
            {reference && confirmed && billing.hasAccess && <PlanWelcome key={reference} freeTest={confirmed === "free_test"} paidTest={confirmed === "paid_test"} />}
        </>
    )
}
