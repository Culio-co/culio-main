// culio.co serves the marketing site; app.culio.co serves sign-in, onboarding, the dashboard and admin.
// The split turns on only when both URLs are set and differ, so previews and plain localhost keep one host.
const origin = (value: string | undefined) => {
    if (!value) return ""
    try { return new URL(value).origin } catch { return "" }
}

export const MARKETING_ORIGIN = origin(process.env.NEXT_PUBLIC_SITE_URL)
export const APP_ORIGIN = origin(process.env.NEXT_PUBLIC_APP_URL)
export const HOST_SPLIT_ENABLED = Boolean(MARKETING_ORIGIN && APP_ORIGIN && MARKETING_ORIGIN !== APP_ORIGIN)

/** Link to a page on app.culio.co (sign-up, dashboard…). Relative when the host split is off. */
export const appHref = (path: string) => HOST_SPLIT_ENABLED ? `${APP_ORIGIN}${path}` : path

/** Link to a page on culio.co (home, terms, blog…). Relative when the host split is off. */
export const marketingHref = (path: string) => HOST_SPLIT_ENABLED ? `${MARKETING_ORIGIN}${path}` : path
