import { Suspense } from "react"
import { ContactImport } from "@/components/dashboard/contacts/import-wizard"
import { PageBody, PageHeader } from "@/components/dashboard/kit"

export default function Page() {
  return (
    <Suspense
      fallback={
        <PageBody>
          <PageHeader title="Import contacts" />
        </PageBody>
      }
    >
      <ContactImport />
    </Suspense>
  )
}
