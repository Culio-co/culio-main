import { AuthScreen } from "@/components/auth/auth-shell"
import EmailVerificationCard from "@/components/auth/email-verification-card"

export default async function VerifyEmailPage({
    searchParams,
}: {
    searchParams: Promise<{ email?: string }>
}) {
    const params = await searchParams
    const email =
        typeof params.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.email)
            ? params.email.trim().toLowerCase()
            : ""
    return (
        <AuthScreen halftone={false}>
            <EmailVerificationCard email={email} />
        </AuthScreen>
    )
}
