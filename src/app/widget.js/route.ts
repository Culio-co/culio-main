import { widgetScript } from "@/lib/capture/public-responses"

// Spec §6 /widget.js?code=<code>&label=<text>: click-to-WhatsApp button that links to /l/<code>. No tracking beyond the redirect.
export function GET(request: Request) {
    const url = new URL(request.url)
    return widgetScript(url.origin, url.searchParams.get("code"), url.searchParams.get("label"))
}
