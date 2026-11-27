"use client"

import Link from "next/link"
import { useEffect, useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { IconClipboard, IconMailOpened } from "@tabler/icons-react"
import { authClient } from "@/lib/auth-client"
import { withInviteReturn } from "@/lib/invite-return"
import { Button, bevelSurface, buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { AuthField } from "./auth-field"
import { AuthPanel } from "./auth-shell"

type CodeCardProps = { email: string; next?: string } & (
    | { purpose: "sign-in"; onBackToLogin: () => void }
    | { purpose?: "email-verification"; onBackToLogin?: never }
)

export default function EmailVerificationCard({ email, purpose = "email-verification", onBackToLogin, next }: CodeCardProps) {
    const router = useRouter()
    const signingIn = purpose === "sign-in"
    const [code, setCode] = useState("")
    const [pending, setPending] = useState(false)
    const [resending, setResending] = useState(false)
    const [cooldown, setCooldown] = useState(60)
    const [notice, setNotice] = useState("")
    const [error, setError] = useState("")

    useEffect(() => {
        if (cooldown <= 0) return
        const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000)
        return () => window.clearTimeout(timer)
    }, [cooldown])

    const updateCode = (value: string) => {
        setCode(value.replace(/\D/g, "").slice(0, 6))
        setError("")
    }

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (pending || resending || code.length !== 6) return
        setPending(true)
        setError("")
        setNotice("")
        try {
            const { error: failure } = signingIn
                ? await authClient.signIn.emailOtp({ email, otp: code })
                : await authClient.emailOtp.verifyEmail({ email, otp: code })
            if (failure) {
                setError(
                    failure.message || "The code is incorrect or expired. Please try again.",
                )
                return
            }
            router.push(withInviteReturn("/success", next))
            router.refresh()
        } catch {
            setError("Unable to connect. Please try again.")
        } finally {
            setPending(false)
        }
    }

    const resend = async () => {
        if (cooldown > 0 || resending || pending) return
        setResending(true)
        setError("")
        setNotice("")
        try {
            const { error: failure } = await authClient.emailOtp.sendVerificationOtp({
                email,
                type: purpose,
            })
            if (failure) {
                setError("Unable to resend right now. Please wait a moment and try again.")
                return
            }
            setCooldown(60)
            setCode("")
            setNotice("A new code has been requested. Check your inbox.")
        } catch {
            setError("Unable to connect. Please try again.")
        } finally {
            setResending(false)
        }
    }

    const paste = async () => {
        try {
            updateCode(await navigator.clipboard.readText())
        } catch {
            setError("Paste the code directly into the OTP field.")
        }
    }

    return (
        <AuthPanel
            footer={
                email && (
                    <>
                        Didn&apos;t receive the code?{" "}
                        <button
                            type="button"
                            onClick={resend}
                            disabled={cooldown > 0 || resending || pending}
                            className="cursor-pointer text-primary hover:underline
                                   disabled:cursor-default disabled:text-muted-foreground disabled:no-underline"
                        >
                            {resending
                                ? "Sending…"
                                : cooldown > 0
                                  ? `Resend in ${cooldown}s`
                                  : "Resend Code"}
                        </button>
                    </>
                )
            }
        >
            <div
                aria-hidden="true"
                className={cn(bevelSurface, "mx-auto mb-6 grid size-14 place-items-center")}
            >
                <IconMailOpened size={30} stroke={1.5} />
            </div>
            <h1 id="auth-title" className="text-center text-lg font-medium tracking-tight">
                Check your inbox
            </h1>
            <p className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">
                {signingIn ? "If this email belongs to a verified account, you’ll receive a six-digit sign-in code. It expires in 10 minutes." : email ? (
                    <>
                        We have sent the 6 digit OTP code.
                        <br />
                        Please check your inbox and spam folder.
                    </>
                ) : (
                    "Return to signup or login to request a verification code."
                )}
            </p>

            {email ? (
                <>
                    <p className="mt-2 text-center text-[11px] break-all text-muted-foreground">
                        {email}
                    </p>
                    <form method="post" onSubmit={submit} className="mt-6 space-y-4">
                        <AuthField
                            id="email-otp"
                            name="otp"
                            label={signingIn ? "Sign-in code" : "Verification code"}
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            autoFocus={signingIn}
                            required
                            value={code.match(/.{1,3}/g)?.join("-") ?? ""}
                            onChange={(event) => updateCode(event.target.value)}
                            aria-invalid={Boolean(error)}
                            aria-describedby={error ? "otp-error" : undefined}
                            placeholder="XXX-XXX"
                            className="tracking-wider"
                            action={
                                <button
                                    type="button"
                                    onClick={paste}
                                    aria-label="Paste verification code"
                                    className="cursor-pointer rounded p-1 text-muted-foreground
                                               focus-visible:outline-2 focus-visible:outline-primary"
                                >
                                    <IconClipboard size={18} stroke={1.5} />
                                </button>
                            }
                        />
                        <Button
                            type="submit"
                            variant="bevel"
                            loading={pending}
                            disabled={pending || code.length !== 6 || resending}
                            className="h-11 w-full text-xs"
                        >
                            {signingIn ? "Log in" : "Verify Email"}
                        </Button>
                    </form>
                    {signingIn && <button type="button" onClick={onBackToLogin} disabled={pending || resending}
                        className="mx-auto mt-4 block min-h-9 cursor-pointer rounded px-2 text-sm text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-primary">
                        Back to login
                    </button>}
                </>
            ) : (
                <Link
                    href={withInviteReturn("/sign-up", next)}
                    className={cn(
                        buttonVariants({ variant: "bevel" }),
                        "mt-6 flex h-11 text-xs",
                    )}
                >
                    Back to signup
                </Link>
            )}

            {error && (
                <p
                    id="otp-error"
                    role="alert"
                    className="mt-4 text-center text-xs leading-relaxed text-destructive"
                >
                    {error}
                </p>
            )}
            {notice && (
                <p
                    role="status"
                    className="mt-4 text-center text-xs leading-relaxed text-muted-foreground"
                >
                    {notice}
                </p>
            )}
        </AuthPanel>
    )
}
