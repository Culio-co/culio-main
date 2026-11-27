import { AuthScreen } from "@/components/auth/auth-shell"
import EmailVerificationCard from "@/components/auth/email-verification-card"
import { inviteReturn } from "@/lib/invite-return"

export default async function VerifyEmailPage({
    searchParams,
}: {
    searchParams: Promise<{ email?: string; next?: string }>
}) {
    const params = await searchParams
    const email =
        typeof params.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.email)
            ? params.email.trim().toLowerCase()
            : ""
    return (
        <AuthScreen halftone={false}>
            <EmailVerificationCard key={email} email={email} next={inviteReturn(params.next)} />
        </AuthScreen>
    )
}
