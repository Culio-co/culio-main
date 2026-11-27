import { redirect } from "next/navigation"
import { requireVerifiedUser } from "@/lib/require-verified-user"
import { fetchAuthQuery } from "@/lib/auth-server"
import BillingReturn from "@/components/onboarding/billing-return"
import { api } from "../../../../convex/_generated/api"
import { parseCheckoutReference } from "../../../../convex/lib/checkoutReturn"

export default async function Page({
    searchParams,
}: {
    searchParams: Promise<{ attempt?: string | string[]; checkout_id?: string | string[] }>
}) {
    await requireVerifiedUser()
    const { attempt, checkout_id } = await searchParams
    const reference =
        parseCheckoutReference(typeof attempt === "string" ? attempt : undefined) ??
        parseCheckoutReference(typeof checkout_id === "string" ? checkout_id : undefined)
    if (!reference) redirect("/dashboard")
    if (await fetchAuthQuery(api.billing.checkoutConfirmation, { reference })) {
        redirect(`/dashboard?welcome=${reference}`)
    }
    return <BillingReturn reference={reference} />
}
