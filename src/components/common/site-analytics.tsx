"use client"

import { Analytics } from "@vercel/analytics/next"

const AUTH_PAGES = ["/sign-in", "/sign-up", "/success", "/verify-email", "/forgot-password", "/reset-password"]

export function SiteAnalytics() {
  return <Analytics beforeSend={event => {
    const url = new URL(event.url, window.location.origin)
    if (url.pathname.startsWith("/invite/") || (AUTH_PAGES.includes(url.pathname) && url.searchParams.has("next"))) return null
    return event
  }} />
}
