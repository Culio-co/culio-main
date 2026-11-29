import AuthCard from "@/components/auth/auth-card"
import { AuthScreen } from "@/components/auth/auth-shell"
import { redirectSignedInUser } from "@/lib/auth-page-redirect"
import { inviteReturn } from "@/lib/invite-return"
import { getLastLoginMethod } from "@/lib/last-login-method"

export default async function SignInPage({
    searchParams,
}: {
    searchParams: Promise<{ provider?: string | string[]; error?: string | string[]; next?: string }>
}) {
    const [params, lastLoginMethod] = await Promise.all([searchParams, getLastLoginMethod()])
    const next = inviteReturn(params.next)
    await redirectSignedInUser({ next })

    return (
        <AuthScreen>
            <AuthCard
                signup={false}
                lastLoginMethod={lastLoginMethod}
                callbackProvider={params.provider}
                callbackError={params.error}
                next={next}
            />
        </AuthScreen>
    )
}
