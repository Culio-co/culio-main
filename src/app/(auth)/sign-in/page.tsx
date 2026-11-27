import AuthCard from "@/components/auth/auth-card"
import { AuthScreen } from "@/components/auth/auth-shell"
import { inviteReturn } from "@/lib/invite-return"
import { getLastLoginMethod } from "@/lib/last-login-method"

export default async function SignInPage({
    searchParams,
}: {
    searchParams: Promise<{ provider?: string | string[]; error?: string | string[]; next?: string }>
}) {
    const [{ provider, error, next }, lastLoginMethod] = await Promise.all([searchParams, getLastLoginMethod()])

    return (
        <AuthScreen>
            <AuthCard
                signup={false}
                lastLoginMethod={lastLoginMethod}
                callbackProvider={provider}
                callbackError={error}
                next={inviteReturn(next)}
            />
        </AuthScreen>
    )
}
