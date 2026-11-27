import { ContactOverview } from "@/components/dashboard/contacts/overview"
import type { Id } from "../../../../../convex/_generated/dataModel"

export default async function Page({ params }: { params: Promise<{ contactId: string }> }) {
  const { contactId } = await params
  return <ContactOverview contactId={contactId as Id<"contacts">} />
}
