import { redirect } from "next/navigation"
import { api } from "../../convex/_generated/api"
import { fetchAuthQuery } from "./auth-server"
import { requireVerifiedUser } from "./require-verified-user"

export async function requirePaidUser() {
    const user = await requireVerifiedUser()
    const billing = await fetchAuthQuery(api.billing.getMine, {})
    if (!billing.hasAccess) redirect("/activate")
    return { user, billing }
}
