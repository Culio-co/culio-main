import { inviteReturn } from "@/lib/invite-return"
import EmailVerificationCard from "@/components/common/email-verification-card"
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ email?: string; next?: string }> }) {
    const params = await searchParams
    const email = typeof params.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.email) ? params.email.trim().toLowerCase() : ""
    return (
        <div className="flex min-h-dvh items-center justify-center bg-white px-6 py-12 text-[#111]">
            <EmailVerificationCard key={email} email={email} next={inviteReturn(params.next)} purpose="email-verification" />
        </div>
    )
}
