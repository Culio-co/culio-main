import { NextResponse, type NextRequest } from "next/server"
import { resolveHostRoute } from "@/lib/host-routing"
import { APP_ORIGIN, HOST_SPLIT_ENABLED, MARKETING_ORIGIN } from "@/lib/site-urls"

export function proxy(request: NextRequest) {
    const route = resolveHostRoute({
        host: request.headers.get("host"),
        pathname: request.nextUrl.pathname,
        marketingOrigin: HOST_SPLIT_ENABLED ? MARKETING_ORIGIN : "",
        appOrigin: HOST_SPLIT_ENABLED ? APP_ORIGIN : "",
    })
    if (route.type === "next") return NextResponse.next()
    const url = request.nextUrl.clone()
    url.pathname = route.pathname
    if (route.type === "rewrite") return NextResponse.rewrite(url)
    const destination = route.origin ? new URL(`${route.pathname}${url.search}`, route.origin) : url
    // Set Location directly: NextResponse.redirect rewrites "localhost" origins to the request host in development.
    return new NextResponse(null, { status: route.permanent ? 308 : 307, headers: { Location: destination.href } })
}

export const config = {
    // Skip API routes, Next internals and files with an extension (assets, robots.txt, sitemap.xml).
    matcher: ["/((?!api/|_next/|_vercel/|.*\\.[^/]+$).*)"],
}
