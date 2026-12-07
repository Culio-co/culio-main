import AuthCard from "@/components/auth/auth-card"
import { AuthScreen } from "@/components/auth/auth-shell"
import { hasSocialSignInError, redirectSignedInUser } from "@/lib/auth-page-redirect"
import { inviteReturn } from "@/lib/invite-return"

export default async function SignInPage({
    searchParams,
}: {
    searchParams: Promise<{ provider?: string | string[]; error?: string | string[]; next?: string }>
}) {
    const params = await searchParams
    const next = inviteReturn(params.next)
    if (!hasSocialSignInError(params.provider, params.error)) await redirectSignedInUser({ next })

    return (
        <AuthScreen>
            <AuthCard
                signup={false}
                callbackProvider={params.provider}
                callbackError={params.error}
                next={next}
            />
        </AuthScreen>
    )
}
