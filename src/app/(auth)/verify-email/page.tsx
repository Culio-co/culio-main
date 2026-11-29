import { AuthScreen } from "@/components/auth/auth-shell"
import EmailVerificationCard from "@/components/auth/email-verification-card"
import SignupVerification from "@/components/auth/signup-verification"
import { termsSections, termsUpdated } from "@/components/common/terms-content"
import { redirectSignedInUser } from "@/lib/auth-page-redirect"
import { inviteReturn } from "@/lib/invite-return"

export default async function VerifyEmailPage({
    searchParams,
}: {
    searchParams: Promise<{ email?: string; next?: string }>
}) {
    const params = await searchParams
    const next = inviteReturn(params.next)
    await redirectSignedInUser({ next, verifyingEmail: true })

    const email =
        typeof params.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.email)
            ? params.email.trim().toLowerCase()
            : ""
    return (
        <AuthScreen>
            {email ? (
                <SignupVerification key={email} email={email} next={next} version={termsUpdated}>
                    <article className="space-y-4 text-muted-foreground [&_a]:text-primary [&_a]:underline [&_ul]:list-disc [&_ul]:pl-5">
                        {termsSections.map(({ id, title, content }, index) => (
                            <section key={id} className="space-y-1">
                                <h3 className="font-medium text-foreground">{index + 1}. {title}</h3>
                                <div className="space-y-2">{content}</div>
                            </section>
                        ))}
                    </article>
                </SignupVerification>
            ) : (
                <EmailVerificationCard email="" next={next} />
            )}
        </AuthScreen>
    )
}
