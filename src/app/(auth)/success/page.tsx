import { redirect } from "next/navigation"

import { redirectSignedInUser } from "@/lib/auth-page-redirect"
import { inviteReturn, withInviteReturn } from "@/lib/invite-return"

export default async function SuccessPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
    const next = inviteReturn((await searchParams).next)
    await redirectSignedInUser({ next })
    redirect(withInviteReturn("/sign-in", next))
}
