import { getSessionCookie } from "better-auth/cookies"
import { ConvexError } from "convex/values"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { api } from "../../convex/_generated/api"
import { isAppError } from "../../convex/lib/errors"
import { fetchAuthQuery, isAuthenticated } from "@/lib/auth-server"
import { withInviteReturn } from "@/lib/invite-return"

async function getAccountHome() {
    const workspace = await fetchAuthQuery(api.workspace.queries.current, {})
    if (workspace.active) return "/dashboard"

    const onboarding = await fetchAuthQuery(api.onboarding.getMine)
    return onboarding?.completedAt ? "/dashboard" : "/onboarding"
}

export function hasSocialSignInError(provider: unknown, error: unknown) {
    return (provider === "google" || provider === "microsoft" || provider === "oauth")
        && typeof error === "string" && error.length > 0
}

export async function redirectSignedInUser({ next, verifyingEmail }: {
    next?: string
    verifyingEmail?: boolean
} = {}) {
    if (!getSessionCookie(await headers()) || !(await isAuthenticated())) return

    let destination
    try {
        const user = await fetchAuthQuery(api.auth.getCurrentUser)
        if (!user) return

        if (user.emailVerified) {
            destination = next ?? await getAccountHome()
        } else if (!verifyingEmail) {
            destination = withInviteReturn(`/verify-email?email=${encodeURIComponent(user.email)}`, next)
        }
    } catch (error) {
        if (isAppError(error, "UNAUTHENTICATED")) return
        if (error instanceof ConvexError && error.data === "Unauthenticated") return
        throw error
    }

    if (destination) redirect(destination)
}
