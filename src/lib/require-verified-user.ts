import { redirect } from "next/navigation"
import { isAuthenticated, fetchAuthQuery } from "./auth-server"
import { api } from "../../convex/_generated/api"

export async function requireVerifiedUser() {
    if (!(await isAuthenticated())) redirect("/auth/signin")
    const user = await fetchAuthQuery(api.auth.getCurrentUser)
    if (!user) redirect("/auth/signin")
    if (!user.emailVerified) redirect(`/auth/verify-email?email=${encodeURIComponent(user.email)}`)
    return user
}
