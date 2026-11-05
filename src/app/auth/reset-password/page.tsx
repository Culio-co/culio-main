import PasswordRecoveryCard from "@/components/common/password-recovery-card"
export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
    const params = await searchParams
    return <PasswordRecoveryCard reset token={params.token} invalid={Boolean(params.error)} />
}
