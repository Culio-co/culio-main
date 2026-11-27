import { cookies } from "next/headers"

export async function getLastLoginMethod() {
    const method = (await cookies()).get("better-auth.last_used_login_method")?.value
    return method === "google" || method === "microsoft" || method === "email" || method === "email-code" ? method : null
}
