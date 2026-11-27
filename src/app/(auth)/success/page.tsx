import { redirect } from "next/navigation"

import { fetchAuthQuery, isAuthenticated } from "@/lib/auth-server"
import { inviteReturn, withInviteReturn } from "@/lib/invite-return"
import { api } from "../../../../convex/_generated/api"

export default async function SuccessPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
    const next = inviteReturn((await searchParams).next)
    if (!(await isAuthenticated())) redirect(withInviteReturn("/sign-in", next))

    const user = await fetchAuthQuery(api.auth.getCurrentUser)
    if (!user) redirect(withInviteReturn("/sign-in", next))
    if (!user.emailVerified) {
        redirect(withInviteReturn(`/verify-email?email=${encodeURIComponent(user.email)}`, next))
    }
    if (next) redirect(next)

    const onboarding = await fetchAuthQuery(api.onboarding.getMine)
    if (!onboarding?.completedAt) redirect("/onboarding")

    redirect("/dashboard")
}
