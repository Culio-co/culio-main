import { getSessionCookie } from "better-auth/cookies"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { isAuthenticated, fetchAuthQuery } from "./auth-server"
import { api } from "../../convex/_generated/api"

export async function requireVerifiedUser() {
    if (!getSessionCookie(await headers()) || !(await isAuthenticated())) redirect("/sign-in")
    const user = await fetchAuthQuery(api.auth.getCurrentUser)
    if (!user) redirect("/sign-in")
    if (!user.emailVerified) redirect(`/verify-email?email=${encodeURIComponent(user.email)}`)
    return user
}
