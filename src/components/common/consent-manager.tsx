import { ConsentManagerProvider } from "@c15t/nextjs"

import { ConsentControls } from "./consent-controls"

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
      <ConsentControls />
      {children}
    </ConsentManagerProvider>
  )
}
