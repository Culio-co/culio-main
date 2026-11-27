"use client"

import { Button, buttonVariants, primaryButtonSurface } from "@/components/ui/button"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"
import { authClient } from "@/lib/auth-client"
import { withInviteReturn } from "@/lib/invite-return"
import { cn } from "@/lib/utils"
import { IconMailOpened } from "@tabler/icons-react"
import { REGEXP_ONLY_DIGITS } from "input-otp"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState, type FormEvent, type RefObject } from "react"
import { AuthPanel } from "./auth-shell"

const codeLength = 6

function normalizeCode(value: string) {
    return value.replace(/\D/g, "").slice(0, codeLength)
}

type CodeCardProps = { email: string; next?: string; disabled?: boolean; inputRef?: RefObject<HTMLInputElement | null> } & (
    | { purpose: "sign-in"; onBackToLogin: () => void }
    | { purpose?: "email-verification"; onBackToLogin?: never }
)

export default function EmailVerificationCard({ email, purpose = "email-verification", onBackToLogin, next, disabled = false, inputRef }: CodeCardProps) {
    const router = useRouter()
    const signingIn = purpose === "sign-in"
    const [code, setCode] = useState("")
    const [pending, setPending] = useState(false)
    const [resending, setResending] = useState(false)
    const [cooldown, setCooldown] = useState(60)
    const [notice, setNotice] = useState("")
    const [error, setError] = useState("")
    const busy = disabled || pending || resending

    useEffect(() => {
        if (cooldown <= 0) return
        const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000)
        return () => window.clearTimeout(timer)
    }, [cooldown])

    const updateCode = (value: string) => {
        setCode(value)
        setError("")
    }

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (busy || code.length !== codeLength) return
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
        if (cooldown > 0 || busy) return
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
            setNotice("")
        } catch {
            setError("Unable to connect. Please try again.")
        } finally {
            setResending(false)
        }
    }

    return (
        <AuthPanel
            footer={
                email && signingIn && (
                    <button
                        type="button"
                        onClick={onBackToLogin}
                        disabled={busy}
                        className="cursor-pointer rounded-sm text-foreground hover:text-primary
                                   focus-visible:outline-2 focus-visible:outline-primary
                                   disabled:cursor-default disabled:opacity-50 disabled:no-underline"
                    >
                        Back to login
                    </button>
                )
            }
        >
            <div
                aria-hidden="true"
                className={cn(
                    "mx-auto mb-4 grid size-14 place-items-center rounded-[14px] border",
                    primaryButtonSurface,
                )}
            >
                <IconMailOpened className="size-8" stroke={1.5} />
            </div>
            <h1 id="auth-title" className="text-center text-lg md:text-xl font-medium tracking-tight">
                Check your inbox
            </h1>
            <p className="text-center text-sm text-muted-foreground">
                {signingIn ? "We sent a verification code to your mail" : email ? (
                    "We have sent you a verification code"
                ) : (
                    "Return to signup or login to request a verification code."
                )}
            </p>

            {email ? (
                <>
                    <form method="post" onSubmit={submit} className="mt-6 space-y-4">
                        <InputOTP
                            ref={inputRef}
                            name="otp"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            autoFocus={signingIn}
                            required
                            disabled={busy}
                            minLength={codeLength}
                            maxLength={codeLength}
                            pattern={REGEXP_ONLY_DIGITS}
                            value={code}
                            onChange={updateCode}
                            onPasteCapture={(event) => {
                                const pastedCode = normalizeCode(event.clipboardData.getData("text/plain"))
                                if (pastedCode.length === codeLength) event.currentTarget.select()
                            }}
                            pasteTransformer={normalizeCode}
                            aria-label={signingIn ? "Sign-in code" : "Verification code"}
                            aria-invalid={Boolean(error)}
                            aria-describedby={error ? "otp-error" : undefined}
                        >
                            <InputOTPGroup aria-hidden="true">
                                <InputOTPSlot index={0} />
                                <InputOTPSlot index={1} />
                                <InputOTPSlot index={2} />
                                <InputOTPSlot index={3} />
                                <InputOTPSlot index={4} />
                                <InputOTPSlot index={5} />
                            </InputOTPGroup>
                        </InputOTP>
                        <Button
                            type="submit"
                            loading={pending}
                            disabled={busy || code.length !== codeLength}
                            className="w-full mt-2"
                        >
                            {signingIn ? "Sign in" : "Verify Email"}
                        </Button>
                    </form>
                    <p className="mt-4 text-center text-xs text-muted-foreground md:text-sm">
                        Didn&apos;t get the code?{" "}
                        <button
                            type="button"
                            onClick={resend}
                            disabled={cooldown > 0 || busy}
                            aria-busy={resending || undefined}
                            className="relative cursor-pointer rounded-sm text-primary hover:underline
                                       focus-visible:outline-2 focus-visible:outline-primary
                                       disabled:cursor-default disabled:text-muted-foreground disabled:no-underline"
                        >
                            <span className={cn(resending && "opacity-0")}>
                                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend"}
                            </span>
                        </button>
                    </p>
                </>
            ) : (
                <Link
                    href={withInviteReturn("/sign-up", next)}
                    className={buttonVariants({ className: "mt-6 flex" })}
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
