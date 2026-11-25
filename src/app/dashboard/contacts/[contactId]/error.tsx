"use client"

import Link from "next/link"
import { EmptyState, PageBody } from "@/components/dashboard/kit"
import { buttonVariants } from "@/components/ui/button"

export default function ContactError() {
  return <PageBody>
    <EmptyState title="Contact unavailable" body="This contact may have been removed, or you may not have access."
      actions={<Link href="/dashboard/contacts" className={buttonVariants({ variant: "outline" })}>Back to contacts</Link>} />
  </PageBody>
}
