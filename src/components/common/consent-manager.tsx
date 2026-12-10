import { ConsentManagerProvider } from "@c15t/nextjs"

import { ConsentControls } from "./consent-controls"
import { MarketingAnalytics } from "./marketing-analytics"

export function ConsentManager({ children }: { children: React.ReactNode }) {
  return (
    <ConsentManagerProvider
      options={{
        mode: "c15t",
        backendURL: '/api/c15t',
        consentCategories: ['necessary', 'measurement', 'experience', 'marketing'],
        ignoreGeoLocation: true,
      }}
    >
      <MarketingAnalytics>
        <ConsentControls />
        {children}
      </MarketingAnalytics>
    </ConsentManagerProvider>
  )
}
