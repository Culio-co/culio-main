import { AuthScreen } from "@/components/auth/auth-shell"
import PasswordRecoveryCard from "@/components/auth/password-recovery-card"
import { redirectSignedInUser } from "@/lib/auth-page-redirect"

export default async function ResetPasswordPage({
    searchParams,
}: {
    searchParams: Promise<{ token?: string; error?: string }>
}) {
    const params = await searchParams
    const token = typeof params.token === "string" ? params.token : undefined
    if (!token) await redirectSignedInUser()

    return (
        <AuthScreen>
            <PasswordRecoveryCard reset token={token} invalid={Boolean(params.error)} />
        </AuthScreen>
    )
}
