import { requireVerifiedUser } from "@/lib/require-verified-user"
import ActivationPage from "@/components/onboarding/activation-page"
import { fetchAuthQuery } from "@/lib/auth-server"
import { api } from "../../../convex/_generated/api"

export default async function Page() {
    await requireVerifiedUser()
    const [pricing, canStartFreeCheckout] = await Promise.all([
        fetchAuthQuery(api.billing.getPricing, {}),
        fetchAuthQuery(api.freeCheckout.canStart, {}),
    ])
    return <ActivationPage pricing={pricing} canStartFreeCheckout={canStartFreeCheckout} />
}
