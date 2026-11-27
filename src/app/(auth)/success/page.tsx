import { redirect } from "next/navigation"

import { fetchAuthQuery, isAuthenticated } from "@/lib/auth-server"
import { api } from "../../../../convex/_generated/api"

export default async function SuccessPage() {
    if (!(await isAuthenticated())) redirect("/sign-in")

    const user = await fetchAuthQuery(api.auth.getCurrentUser)
    if (!user) redirect("/sign-in")
    if (!user.emailVerified) {
        redirect(`/verify-email?email=${encodeURIComponent(user.email)}`)
    }

    const onboarding = await fetchAuthQuery(api.onboarding.getMine)
    if (!onboarding?.completedAt) redirect("/onboarding")

    redirect("/dashboard")
}
