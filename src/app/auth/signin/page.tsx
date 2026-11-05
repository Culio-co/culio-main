import { getLastLoginMethod } from "@/lib/last-login-method"
import AuthCard from "@/components/common/auth-card"
import HalftoneBackground from "@/components/common/halftone-background"

export default async function SigninPage() {
    const lastLoginMethod = await getLastLoginMethod()
    return (
        <div className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden bg-white px-6 py-12 text-[#111]">
            <HalftoneBackground />
            <AuthCard signup={false} lastLoginMethod={lastLoginMethod} />
        </div>
    )
}
