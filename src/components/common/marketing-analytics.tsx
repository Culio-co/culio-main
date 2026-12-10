"use client"

import { ClientSideOptionsProvider } from "@c15t/nextjs/client"
import { useEffect, useRef, type ReactNode } from "react"

import { appHref } from "@/lib/site-urls"

const measurementId = "G-F2FJVCR8WZ"

function getDataLayer() {
  const browser = window as Window & { dataLayer?: unknown[] }
  return (browser.dataLayer ??= [])
}

function gtag(...args: [string, ...unknown[]]): void
function gtag() {
  // eslint-disable-next-line prefer-rest-params -- Google expects an arguments object for tag commands.
  getDataLayer().push(arguments)
}

function setAnalyticsConsent(command: "default" | "update", granted: boolean) {
  gtag("consent", command, {
    analytics_storage: granted ? "granted" : "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  })
}

export function MarketingAnalytics({ children }: { children: ReactNode }) {
  const measurementAllowed = useRef(false)

  useEffect(() => {
    const authOrigin = new URL(appHref("/sign-up"), window.location.origin).origin

    function trackAuthClick(event: MouseEvent) {
      if (!measurementAllowed.current || !(event.target instanceof Element)) return

      const link = event.target.closest<HTMLAnchorElement>("a[href]")
      if (!link || link.origin !== authOrigin) return

      const path = link.pathname.replace(/\/$/, "")
      if (path !== "/sign-up" && path !== "/sign-in") return

      gtag("event", "sign_up", {
        send_to: measurementId,
        auth_action: path === "/sign-in" ? "sign_in" : "sign_up",
      })
    }

    document.addEventListener("click", trackAuthClick, true)
    return () => document.removeEventListener("click", trackAuthClick, true)
  }, [])

  return (
    <ClientSideOptionsProvider
      scripts={[
        {
          id: "culio-google-tag-manager",
          src: "https://www.googletagmanager.com/gtm.js?id=GTM-M8Z7XWV6",
          category: "measurement",
          async: true,
          onBeforeLoad: () => {
            setAnalyticsConsent("default", false)
            setAnalyticsConsent("update", true)
            getDataLayer().push({ "gtm.start": Date.now(), event: "gtm.js" })
            measurementAllowed.current = true
          },
          onDelete: () => {
            measurementAllowed.current = false
            setAnalyticsConsent("update", false)
          },
        },
      ]}
    >
      {children}
    </ClientSideOptionsProvider>
  )
}
