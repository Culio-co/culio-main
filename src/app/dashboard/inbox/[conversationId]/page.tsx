import { Inbox } from "@/components/dashboard/inbox/inbox"
import type { Id } from "../../../../../convex/_generated/dataModel"

export default async function Page({ params }: { params: Promise<{ conversationId: string }> }) {
  const { conversationId } = await params
  return <Inbox conversationId={conversationId as Id<"conversations">} />
}
