import { inviteReturn } from "@/lib/invite-return"
import { getLastLoginMethod } from "@/lib/last-login-method"
import AuthCard from "@/components/common/auth-card"
import HalftoneBackground from "@/components/common/halftone-background"

export default async function SigninPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
    const next = inviteReturn((await searchParams).next)
    const lastLoginMethod = await getLastLoginMethod()
    return (
        <div className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden bg-white px-6 py-12 text-[#111]">
            <HalftoneBackground />
            <AuthCard next={next} signup={false} lastLoginMethod={lastLoginMethod} />
        </div>
    )
}
