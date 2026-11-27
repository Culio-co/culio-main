import { Suspense } from "react"
import { ContactsList } from "@/components/dashboard/contacts/contacts-list"
import { PageBody, PageHeader } from "@/components/dashboard/kit"

export default function Page() {
  return (
    <Suspense
      fallback={
        <PageBody>
          <PageHeader title="Contacts" />
        </PageBody>
      }
    >
      <ContactsList />
    </Suspense>
  )
}
