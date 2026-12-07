import { requireVerifiedUser } from "@/lib/require-verified-user"
import ActivationPage from "@/components/onboarding/activation-page"
import { displayCurrencyForCountry } from "@/lib/activation-currency"
import { fetchAuthQuery } from "@/lib/auth-server"
import { api } from "../../../convex/_generated/api"

export default async function Page() {
    const user = await requireVerifiedUser()
    const [pricing, canStartFreeCheckout, workspace, onboarding] = await Promise.all([
        fetchAuthQuery(api.billing.getPricing, {}),
        fetchAuthQuery(api.freeCheckout.canStart, {}),
        fetchAuthQuery(api.workspace.queries.current, {}),
        fetchAuthQuery(api.onboarding.getMine, {}),
    ])

    return (
        <ActivationPage
            key={user._id}
            userId={user._id}
            email={user.email}
            image={user.image}
            pricing={pricing}
            initialCurrency={displayCurrencyForCountry(onboarding?.country)}
            canStartFreeCheckout={canStartFreeCheckout}
            workspaceStatus={workspace.active?.entitlements.status}
        />
    )
}
