import { AuthScreen } from "@/components/auth/auth-shell"
import PasswordRecoveryCard from "@/components/auth/password-recovery-card"

export default async function ResetPasswordPage({
    searchParams,
}: {
    searchParams: Promise<{ token?: string; error?: string }>
}) {
    const params = await searchParams
    return (
        <AuthScreen>
            <PasswordRecoveryCard reset token={params.token} invalid={Boolean(params.error)} />
        </AuthScreen>
    )
}
