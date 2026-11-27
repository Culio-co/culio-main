// Pure routing rules for the culio.co / app.culio.co split. Used by src/proxy.ts and tested in tests/host-routing.test.mjs.

/** Path prefixes that belong to app.culio.co. Everything else is marketing. */
export const APP_PATH_PREFIXES = [
    "/sign-in",
    "/sign-up",
    "/forgot-password",
    "/reset-password",
    "/verify-email",
    "/success",
    "/onboarding",
    "/dashboard",
    "/activate",
    "/billing",
    "/admin",
    "/invite",
] as const

/** Public links that may be printed or embedded (QR codes, capture links), so they work on both hosts. */
export const SHARED_PATH_PREFIXES = ["/l", "/o"] as const

const LEGACY_AUTH_PATHS: Record<string, string> = {
    "/auth/signin": "/sign-in",
    "/auth/signup": "/sign-up",
    "/auth/success": "/success",
    "/auth/verify-email": "/verify-email",
    "/auth/forgot-password": "/forgot-password",
    "/auth/reset-password": "/reset-password",
}

const matches = (prefixes: readonly string[], pathname: string) =>
    prefixes.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))

export const isAppPath = (pathname: string) => matches(APP_PATH_PREFIXES, pathname)
export const isSharedPath = (pathname: string) => matches(SHARED_PATH_PREFIXES, pathname)

export type HostRoute =
    | { type: "next" }
    | { type: "redirect"; origin: string; pathname: string; permanent: boolean }
    | { type: "rewrite"; pathname: string }

export function resolveHostRoute({ host, pathname, marketingOrigin, appOrigin }: {
    host: string | null
    pathname: string
    /** Empty strings turn the split off. */
    marketingOrigin: string
    appOrigin: string
}): HostRoute {
    const splitEnabled = Boolean(marketingOrigin && appOrigin && marketingOrigin !== appOrigin)
    const legacy = LEGACY_AUTH_PATHS[pathname.replace(/\/+$/, "")]
    const appHost = splitEnabled ? new URL(appOrigin).host : null
    const marketingHost = splitEnabled ? new URL(marketingOrigin).host : null
    const onApp = host !== null && host === appHost
    const onMarketing = host !== null && host === marketingHost

    if (legacy) {
        // Old /auth/* links from emails and bookmarks.
        return { type: "redirect", origin: onMarketing ? appOrigin : "", pathname: legacy, permanent: true }
    }
    if (isSharedPath(pathname)) return { type: "next" }
    if (onApp) {
        if (pathname === "/") return { type: "rewrite", pathname: "/success" }
        if (isAppPath(pathname)) return { type: "next" }
        return { type: "redirect", origin: marketingOrigin, pathname, permanent: true }
    }
    if (onMarketing && isAppPath(pathname)) {
        return { type: "redirect", origin: appOrigin, pathname, permanent: false }
    }
    // Previews, plain localhost, www (Vercel redirects it), or a marketing page on the marketing host.
    return { type: "next" }
}
