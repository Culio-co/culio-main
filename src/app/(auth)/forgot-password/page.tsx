import { AuthScreen } from "@/components/auth/auth-shell"
import PasswordRecoveryCard from "@/components/auth/password-recovery-card"

export default function ForgotPasswordPage() {
    return (
        <AuthScreen>
            <PasswordRecoveryCard />
        </AuthScreen>
    )
}
