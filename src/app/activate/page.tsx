import { requireVerifiedUser } from "@/lib/require-verified-user"
import ActivationPage from "@/components/onboarding/activation-page"
import { fetchAuthQuery } from "@/lib/auth-server"
import { api } from "../../../convex/_generated/api"

export default async function Page() {
    const user = await requireVerifiedUser()
    const [pricing, canStartFreeCheckout, workspace] = await Promise.all([
        fetchAuthQuery(api.billing.getPricing, {}),
        fetchAuthQuery(api.freeCheckout.canStart, {}),
        fetchAuthQuery(api.workspace.queries.current, {}),
    ])

    return (
        <ActivationPage
            userId={user._id}
            image={user.image}
            pricing={pricing}
            canStartFreeCheckout={canStartFreeCheckout}
            workspaceStatus={workspace.active?.entitlements.status}
        />
    )
}
