"use client"

import { ClientSideOptionsProvider } from "@c15t/nextjs/client"
import type { ReactNode } from "react"

function getDataLayer() {
  const browser = window as Window & { dataLayer?: unknown[] }
  return (browser.dataLayer ??= [])
}

function setAnalyticsConsent(command: "default" | "update", granted: boolean) {
  // Google expects gtag commands as arguments objects in the data layer.
  function gtag(..._args: unknown[]) {
    getDataLayer().push(arguments)
  }

  gtag("consent", command, {
    analytics_storage: granted ? "granted" : "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  })
}

export function MarketingAnalytics({ children }: { children: ReactNode }) {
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
          },
          onDelete: () => setAnalyticsConsent("update", false),
        },
      ]}
    >
      {children}
    </ClientSideOptionsProvider>
  )
}
