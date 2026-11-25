import { inviteReturn } from "@/lib/invite-return"
import EmailVerificationCard from "@/components/common/email-verification-card"
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ email?: string; next?: string }> }) {
    const params = await searchParams
    const email = typeof params.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.email) ? params.email.trim().toLowerCase() : ""
    return <EmailVerificationCard email={email} next={inviteReturn(params.next)} />
}
