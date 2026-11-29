import { AuthScreen } from "@/components/auth/auth-shell"
import PasswordRecoveryCard from "@/components/auth/password-recovery-card"
import { redirectSignedInUser } from "@/lib/auth-page-redirect"

export default async function ForgotPasswordPage() {
    await redirectSignedInUser()

    return (
        <AuthScreen>
            <PasswordRecoveryCard />
        </AuthScreen>
    )
}
