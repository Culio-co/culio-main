import { cookies } from "next/headers"

export async function getLastLoginMethod() {
    const method = (await cookies()).get("better-auth.last_used_login_method")?.value
    return method === "google" || method === "email" ? method : null
}
