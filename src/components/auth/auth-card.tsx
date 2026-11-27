"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import { FcGoogle } from "react-icons/fc"

import { Button } from "@/components/ui/button"
import { authClient } from "@/lib/auth-client"
import { withInviteReturn } from "@/lib/invite-return"
import { cn } from "@/lib/utils"
import { AuthField, PasswordToggle } from "./auth-field"
import { AuthLogo, AuthPanel } from "./auth-shell"
import EmailVerificationCard from "./email-verification-card"

function MicrosoftLogo({ className }: { className?: string }) {
    return (
        <svg aria-hidden="true" viewBox="-3 -3 29 29" className={className}>
            <path className="fill-[#f25022]" d="M0 0h11v11H0z" />
            <path className="fill-[#7fba00]" d="M12 0h11v11H12z" />
            <path className="fill-[#00a4ef]" d="M0 12h11v11H0z" />
            <path className="fill-[#ffb900]" d="M12 12h11v11H12z" />
        </svg>
    )
}

const socialProviders = [
    { id: "google", name: "Google", Icon: FcGoogle },
    { id: "microsoft", name: "Microsoft", Icon: MicrosoftLogo },
] as const

type SocialProvider = (typeof socialProviders)[number]
type LoginMethod = SocialProvider["id"] | "email" | "email-code"

function getCallbackNotice(providerId: unknown, error: unknown) {
    const provider = socialProviders.find(({ id }) => id === providerId)
    if (!provider || typeof error !== "string" || !error) return ""
    if (error === "account_not_linked") return "An account with this email already exists. Use your original sign-in method."
    if (error === "email_not_found") return `${provider.name} didn’t share an email address. Use another account or sign in with email.`
    return `${provider.name} sign-in wasn’t completed. Try again or use another sign-in method.`
}

function LastLoginBadge() {
    return (
        <span
            className="pointer-events-none absolute -top-2.5 right-3 z-10 rounded-md border
                       border-primary/25 bg-card px-2 py-0.5 text-[10px] leading-none
                       font-medium text-foreground"
        >
            Last logged in with
        </span>
    )
}

export default function AuthCard({
    signup,
    lastLoginMethod,
    callbackProvider,
    callbackError,
    next,
}: {
    signup: boolean
    lastLoginMethod?: LoginMethod | null
    callbackProvider?: string | string[]
    callbackError?: string | string[]
    next?: string
}) {
    const [emailOpen, setEmailOpen] = useState(!signup)
    const [emailMethod, setEmailMethod] = useState<"email-code" | "email">("email-code")
    const [codeRequest, setCodeRequest] = useState({ email: "", sent: false })
    const usingCode = !signup && emailMethod === "email-code"
    const router = useRouter()
    const [showPassword, setShowPassword] = useState(false)
    const [pending, setPending] = useState<LoginMethod | null>(null)
    const [notice, setNotice] = useState(() => getCallbackNotice(callbackProvider, callbackError))

    const socialSignIn = async ({ id, name }: SocialProvider) => {
        if (pending) return
        setNotice("")
        setPending(id)
        try {
            const authPath = signup ? "/sign-up" : "/sign-in"
            const { error } = await authClient.signIn.social({
                provider: id,
                callbackURL: withInviteReturn("/success", next),
                errorCallbackURL: withInviteReturn(`${authPath}?provider=${id}`, next),
            })
            if (error) {
                setNotice(error.code === "PROVIDER_NOT_FOUND"
                    ? `${name} sign-in is unavailable. Please use another sign-in method.`
                    : `Unable to start ${name} sign-in. Please try again.`)
                setPending(null)
            }
        } catch {
            setNotice("Unable to connect. Please try again.")
            setPending(null)
        }
    }

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (pending) return
        const form = new FormData(event.currentTarget)
        const email = String(form.get("email") ?? "").trim()
        setPending("email")
        setNotice("")
        try {
            if (usingCode) {
                const { error } = await authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" })
                if (error) {
                    setNotice(error.status === 429 ? "Please wait a minute before requesting another code." : "Unable to send a code. Please try again.")
                    return
                }
                setCodeRequest({ email, sent: true })
                return
            }
            const password = String(form.get("password") ?? "")
            const { data, error } = signup
                ? await authClient.signUp.email({ email, password, name: email.split("@")[0] })
                : await authClient.signIn.email({ email, password })
            if (error) {
                if (!signup && error.code === "EMAIL_NOT_VERIFIED") {
                    router.push(withInviteReturn(`/verify-email?email=${encodeURIComponent(email)}`, next))
                    return
                }
                setNotice(error.message || "Unable to continue. Please try again.")
                return
            }
            if (data?.user) {
                router.push(
                    withInviteReturn(signup ? `/verify-email?email=${encodeURIComponent(email)}` : "/success", next),
                )
                router.refresh()
            } else {
                setNotice("Unable to confirm authentication. Please try again.")
            }
        } catch {
            setNotice("Unable to connect. Please try again.")
        } finally {
            setPending(null)
        }
    }
    const Heading = signup ? "h2" : "h1"

    if (codeRequest.sent) {
        return <EmailVerificationCard email={codeRequest.email} purpose="sign-in" next={next}
            onBackToLogin={() => setCodeRequest({ ...codeRequest, sent: false })} />
    }

    return (
        <AuthPanel
            footer={
                <>
                    {signup ? "Already have an account?" : "Don't have an account?"}{" "}
                    <Link
                        href={withInviteReturn(signup ? "/sign-in" : "/sign-up", next)}
                        className="text-primary"
                    >
                        {signup ? "Sign in" : "Sign up"}
                    </Link>
                </>
            }
        >
            <AuthLogo />
            <Heading id="auth-title" className="text-center text-xl font-medium tracking-tight">
                {signup ? "Welcome to Culio" : "Welcome back"}
            </Heading>
            <p className="text-center text-sm text-muted-foreground">
                {signup ? "Better conversations start here." : (
                    <>
                        {usingCode ? "We'll email you a code or" : "Use your password, or"}{" "}
                        <button
                            type="button"
                            disabled={Boolean(pending)}
                            onClick={() => {
                                setEmailMethod(usingCode ? "email" : "email-code")
                                setShowPassword(false)
                                setNotice("")
                            }}
                            className="cursor-pointer rounded-sm text-foreground hover:text-primary
                                       focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary
                                       disabled:cursor-default disabled:opacity-60"
                        >
                            {usingCode ? "use password" : "get a code"}
                        </button>.
                    </>
                )}
            </p>

            <div className={cn("mt-6 grid gap-2", emailOpen && "grid-cols-2")}>
                {socialProviders.map(provider => {
                    const { id, name, Icon } = provider
                    const connecting = pending === id
                    return (
                        <div key={id} className="relative">
                            {!signup && lastLoginMethod === id && <LastLoginBadge />}
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => socialSignIn(provider)}
                                disabled={Boolean(pending)}
                                loading={connecting}
                                className={cn("w-full", emailOpen && "px-2")}
                            >
                                <span className={cn("flex items-center gap-1.5", !emailOpen && "w-46 text-left")}>
                                    <Icon aria-hidden="true" className="size-5 shrink-0" />
                                    <span>{emailOpen ? name : `Continue with ${name}`}</span>
                                </span>
                            </Button>
                        </div>
                    )
                })}
            </div>

            {emailOpen ? (
                <form method="post" onSubmit={submit} className="mt-4 space-y-2">
                    <div className="relative">
                        {!signup && lastLoginMethod === emailMethod && <LastLoginBadge />}
                        <AuthField
                            label="Email"
                            name="email"
                            type="email"
                            defaultValue={codeRequest.email}
                            autoFocus={Boolean(codeRequest.email)}
                            autoComplete="email"
                            placeholder="example@culio.co"
                            required
                        />
                    </div>
                    {!usingCode && <AuthField
                        label="Password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        minLength={signup ? 8 : undefined}
                        maxLength={128}
                        autoComplete={signup ? "new-password" : "current-password"}
                        placeholder="Enter your password"
                        onChange={(event) => {
                            if (!event.currentTarget.value) setShowPassword(false)
                        }}
                        required
                        action={
                            <PasswordToggle
                                visible={showPassword}
                                label={showPassword ? "Hide password" : "Show password"}
                                onToggle={() => setShowPassword(!showPassword)}
                            />
                        }
                    />}

                    {!signup && !usingCode && (
                        <p className="pt-2 text-center text-sm text-muted-foreground">
                            Forgot password?{" "}
                            <Link
                                href="/forgot-password"
                                className="text-foreground hover:underline"
                            >
                                Reset
                            </Link>
                        </p>
                    )}

                    <Button
                        type="submit"
                        disabled={Boolean(pending)}
                        loading={pending === "email"}
                        className="mt-4 w-full"
                    >
                        {signup ? "Create account" : usingCode ? "Continue with email" : "Sign in"}
                    </Button>
                </form>
            ) : (
                <>
                    <div className="my-3 flex items-center gap-3 text-sm text-muted-foreground">
                        <span className="flex-1 border-t border-dashed border-border" />
                        or
                        <span className="flex-1 border-t border-dashed border-border" />
                    </div>
                    <Button
                        type="button"
                        disabled={Boolean(pending)}
                        onClick={() => setEmailOpen(true)}
                        className="w-full"
                    >
                        Continue with password
                    </Button>
                </>
            )}

            {notice && (
                <p
                    role="alert"
                    className="mt-4 text-center text-xs leading-relaxed font-medium text-destructive"
                >
                    {notice}
                </p>
            )}
        </AuthPanel>
    )
}
