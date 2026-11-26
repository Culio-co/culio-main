"use client"

import { DashboardProblem, PageBody } from "@/components/dashboard/kit"

export default function ContactError({ error, reset }: { error: Error; reset: () => void }) {
  return <PageBody>
    <DashboardProblem error={error} retry={reset} title="Contact couldn’t load" unavailable="Contact unavailable"
      back={{ href: "/dashboard/contacts", label: "Back to contacts" }} />
  </PageBody>
}
