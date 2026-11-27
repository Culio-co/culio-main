import { requireVerifiedUser } from "@/lib/require-verified-user"
import DashboardPage from "@/components/onboarding/dashboard-page"
import PlanWelcome from "@/components/onboarding/plan-welcome"
import { fetchAuthQuery } from "@/lib/auth-server"
import { api } from "../../../convex/_generated/api"
import { parseCheckoutReference } from "../../../convex/lib/checkoutReturn"

export default async function Page({
    searchParams,
}: {
    searchParams: Promise<{ welcome?: string | string[] }>
}) {
    const user = await requireVerifiedUser()
    const { welcome } = await searchParams
    const reference = parseCheckoutReference(typeof welcome === "string" ? welcome : undefined)
    const [billing, confirmed] = await Promise.all([
        fetchAuthQuery(api.billing.getMine, {}),
        reference ? fetchAuthQuery(api.billing.checkoutConfirmation, { reference }) : null,
    ])
    return (
        <>
            <DashboardPage
                userId={user._id}
                initialBilling={billing}
                showBillingSwitch={process.env.NODE_ENV === "development"}
            />
            {reference && confirmed && billing.hasAccess && (
                <PlanWelcome
                    key={reference}
                    freeTest={confirmed === "free_test"}
                    paidTest={confirmed === "paid_test"}
                />
            )}
        </>
    )
}
