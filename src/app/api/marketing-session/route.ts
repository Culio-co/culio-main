import { getSessionCookie } from "better-auth/cookies"
import { isAuthenticated } from "@/lib/auth-server"
import { APP_ORIGIN, HOST_SPLIT_ENABLED, MARKETING_ORIGIN } from "@/lib/site-urls"

export async function GET(request: Request) {
    const origin = request.headers.get("origin")
    const headers = new Headers({ "Cache-Control": "private, no-store", Vary: "Origin" })

    if (HOST_SPLIT_ENABLED && origin && origin !== APP_ORIGIN) {
        const isCulioMarketingOrigin =
            (MARKETING_ORIGIN === "https://culio.co" || MARKETING_ORIGIN === "https://www.culio.co") &&
            (origin === "https://culio.co" || origin === "https://www.culio.co")
        if (origin !== MARKETING_ORIGIN && !isCulioMarketingOrigin) {
            return new Response(null, { status: 403, headers })
        }
        headers.set("Access-Control-Allow-Origin", origin)
        headers.set("Access-Control-Allow-Credentials", "true")
    }

    const signedIn = Boolean(getSessionCookie(request)) && await isAuthenticated()
    return Response.json({ signedIn }, { headers })
}
