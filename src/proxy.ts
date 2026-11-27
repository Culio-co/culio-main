import { NextResponse, type NextRequest } from "next/server"
import { resolveHostRoute } from "@/lib/host-routing"
import { APP_ORIGIN, HOST_SPLIT_ENABLED, MARKETING_ORIGIN } from "@/lib/site-urls"

export function proxy(request: NextRequest) {
    const host = request.headers.get("host")
    const route = resolveHostRoute({
        host,
        pathname: request.nextUrl.pathname,
        marketingOrigin: HOST_SPLIT_ENABLED ? MARKETING_ORIGIN : "",
        appOrigin: HOST_SPLIT_ENABLED ? APP_ORIGIN : "",
    })
    if (route.type === "next") return NextResponse.next()
    // Build same-host URLs from the Host header: in development nextUrl reports app.localhost as localhost.
    const self = host ? `${request.nextUrl.protocol}//${host}` : request.nextUrl.origin
    const destination = new URL(`${route.pathname}${request.nextUrl.search}`, route.type === "redirect" && route.origin ? route.origin : self)
    if (route.type === "rewrite") return NextResponse.rewrite(destination)
    // Set Location directly so Next does not turn cross-host redirects into relative ones.
    return new NextResponse(null, { status: route.permanent ? 308 : 307, headers: { Location: destination.href } })
}

export const config = {
    // Skip API routes, Next internals and files with an extension (assets, robots.txt, sitemap.xml).
    matcher: ["/((?!api/|_next/|_vercel/|.*\\.[^/]+$).*)"],
}
