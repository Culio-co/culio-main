"use client"

import Link from "next/link"
import { useState, type FormEvent } from "react"

import { authClient } from "@/lib/auth-client"
import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { AuthField, PasswordToggle } from "./auth-field"
import { AuthLogo, AuthPanel } from "./auth-shell"

const messages = {
    forgot: {
        title: "Forgot your password?",
        description: "Enter your email and we’ll send you a link to reset your password.",
    },
    sent: {
        title: "Check your inbox",
        description:
            "If an account exists for this email, you’ll receive a password-reset link. Check your spam folder too.",
    },
    reset: {
        title: "Set a new password",
        description: "Choose a new password for your Culio account.",
    },
    updated: {
        title: "Password updated",
        description: "Your password has been changed. Log in with your new password.",
    },
    unavailable: {
        title: "Link unavailable",
        description:
            "This reset link is missing, invalid, or expired. Request a new link to continue.",
    },
}

export default function PasswordRecoveryCard({
    reset = false,
    token,
    invalid = false,
}: {
    reset?: boolean
    token?: string
    invalid?: boolean
}) {
    const [pending, setPending] = useState(false)
    const [complete, setComplete] = useState(false)
    const [notice, setNotice] = useState("")
    const [showPassword, setShowPassword] = useState(false)
    const [email, setEmail] = useState("")
    const unusable = reset && (!token || invalid)

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (pending || unusable) return
        const form = new FormData(event.currentTarget)
        setNotice("")
        if (reset && form.get("password") !== form.get("confirmPassword")) {
            setNotice("Your passwords do not match.")
            return
        }
        setPending(true)
        try {
            const { error } = reset
                ? await authClient.resetPassword({
                      token: token!,
                      newPassword: String(form.get("password")),
                  })
                : await authClient.requestPasswordReset({
                      email: email.trim(),
                      redirectTo: `${window.location.origin}/reset-password`,
                  })
            if (error) {
                setNotice(
                    reset
                        ? "This reset link is invalid or has expired. Please request a new one."
                        : "Unable to send the request. Please try again shortly.",
                )
                return
            }
            setComplete(true)
        } catch {
            setNotice("Unable to connect. Please try again.")
        } finally {
            setPending(false)
        }
    }

    const message = reset
        ? messages[unusable ? "unavailable" : complete ? "updated" : "reset"]
        : messages[complete ? "sent" : "forgot"]

    return (
        <AuthPanel
            footer={
                <>
                    Remember your password?{" "}
                    <Link href="/sign-in" className="text-primary hover:underline">
                        Log in
                    </Link>
                </>
            }
        >
            <AuthLogo />
            <h1 id="auth-title" className="text-center text-xl font-medium tracking-tight">
                {message.title}
            </h1>
            <p className="mt-2 text-center text-sm leading-relaxed text-muted-foreground">
                {message.description}
            </p>

            {!complete && !unusable && (
                <form onSubmit={submit} className="mt-7 space-y-3">
                    {reset ? (
                        <>
                            <AuthField
                                id="new-password"
                                name="password"
                                label="New password"
                                type={showPassword ? "text" : "password"}
                                autoComplete="new-password"
                                minLength={8}
                                maxLength={128}
                                placeholder="Enter a new password"
                                required
                                action={
                                    <PasswordToggle
                                        visible={showPassword}
                                        label={
                                            showPassword ? "Hide passwords" : "Show passwords"
                                        }
                                        onToggle={() => setShowPassword(!showPassword)}
                                    />
                                }
                            />
                            <AuthField
                                name="confirmPassword"
                                label="Confirm password"
                                type={showPassword ? "text" : "password"}
                                autoComplete="new-password"
                                minLength={8}
                                maxLength={128}
                                placeholder="Enter your password again"
                                required
                            />
                        </>
                    ) : (
                        <AuthField
                            name="email"
                            label="Email"
                            type="email"
                            autoComplete="email"
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                            placeholder="example@culio.co"
                            required
                        />
                    )}
                    <Button
                        type="submit"
                        variant="bevel"
                        loading={pending}
                        className="mt-4 h-11 w-full"
                    >
                        {reset ? "Reset password" : "Send reset link"}
                    </Button>
                </form>
            )}

            {notice && (
                <p
                    role="alert"
                    className="mt-4 text-center text-xs leading-relaxed font-medium text-destructive"
                >
                    {notice}{" "}
                    {reset && (
                        <Link href="/forgot-password" className="underline">
                            Request a new link
                        </Link>
                    )}
                </p>
            )}

            {(unusable || (complete && reset)) && (
                <Link
                    href={unusable ? "/forgot-password" : "/sign-in"}
                    className={cn(buttonVariants({ variant: "bevel" }), "mt-7 flex h-11")}
                >
                    {unusable ? "Request a new link" : "Back to login"}
                </Link>
            )}

            {complete && !reset && (
                <button
                    type="button"
                    onClick={() => {
                        setComplete(false)
                        setNotice("")
                    }}
                    className="mt-6 w-full cursor-pointer text-center text-xs text-muted-foreground hover:underline"
                >
                    Try another email
                </button>
            )}
        </AuthPanel>
    )
}
