"use client"

import { Analytics } from "@vercel/analytics/next"

export function SiteAnalytics() {
  return <Analytics beforeSend={event => {
    const url = new URL(event.url, window.location.origin)
    if (url.pathname.startsWith("/invite/") || (url.pathname.startsWith("/auth/") && url.searchParams.has("next"))) return null
    return event
  }} />
}
