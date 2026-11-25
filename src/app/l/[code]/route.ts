import { ConvexHttpClient } from "convex/browser"
import { api } from "../../../../convex/_generated/api"
import { CAPTURE_CODE, notFoundResponse, scanResponse } from "@/lib/capture/public-responses"

// Spec §6 /l/[code]: records `capture.scanned` and redirects to wa.me / sms:. Public; no cookies, no PII.
export const dynamic = "force-dynamic"

export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
    const { code } = await params
    if (!CAPTURE_CODE.test(code)) return notFoundResponse()
    const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL
    if (!convexUrl) return new Response("Unavailable", { status: 503, headers: { "Cache-Control": "no-store" } })
    try {
        const result = await new ConvexHttpClient(convexUrl).mutation(api.capture.redirects.scan, { code })
        return scanResponse(result)
    } catch {
        console.error("Capture link lookup failed")
        return new Response("Please try again", { status: 502, headers: { "Cache-Control": "no-store" } })
    }
}
