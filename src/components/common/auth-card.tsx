"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { marketingHref } from "@/lib/site-urls"
import { withInviteReturn } from "@/lib/invite-return"
import { marketingHref } from "@/lib/site-urls"
import { authClient } from "@/lib/auth-client"
import type { FormEvent } from "react"
import { useState } from "react"
import { FcGoogle } from "react-icons/fc"
import { IconEye, IconEyeOff } from "@tabler/icons-react"
import { Button } from "@/components/ui/button"
import EmailVerificationCard from "./email-verification-card"

const providerNames = { google: "Google", microsoft: "Microsoft" } as const
type SocialProvider = keyof typeof providerNames
type LoginMethod = SocialProvider | "email" | "email-code"

function callbackNotice(provider: string | null, error: string | null) {
    if (!error || (provider !== "google" && provider !== "microsoft")) return ""
    if (error === "account_not_linked") return "An account with this email already exists. Use your original sign-in method."
    if (error === "email_not_found") return `${providerNames[provider]} didn’t share an email address. Use another account or sign in with email.`
    return `${providerNames[provider]} sign-in wasn’t completed. Try again or use another sign-in method.`
}

function MicrosoftLogo() {
    return (
        <svg aria-hidden="true" viewBox="0 0 23 23" className="size-5 shrink-0">
            <path className="fill-[#f25022]" d="M0 0h11v11H0z" />
            <path className="fill-[#7fba00]" d="M12 0h11v11H12z" />
            <path className="fill-[#00a4ef]" d="M0 12h11v11H0z" />
            <path className="fill-[#ffb900]" d="M12 12h11v11H12z" />
        </svg>
    )
}

function LastLoginBadge() {
    return <span className="pointer-events-none absolute -top-2.5 right-3 z-10 rounded-md border border-orange-200 bg-orange-50 px-2 py-0.5 text-[10px] font-medium leading-none text-orange-700">Last logged in with</span>
}

export default function AuthCard({ signup, lastLoginMethod, next }: { signup: boolean; next?: string; lastLoginMethod?: LoginMethod | null }) {
    const [emailOpen, setEmailOpen] = useState(!signup)
    const [emailMethod, setEmailMethod] = useState<"email-code" | "email">("email-code")
    const [codeRequest, setCodeRequest] = useState({ email: "", sent: false })
    const usingCode = !signup && emailMethod === "email-code"
    const router = useRouter()
    const [showPassword, setShowPassword] = useState(false)
    const [pending, setPending] = useState<LoginMethod | null>(null)
    const params = useSearchParams()
    const [notice, setNotice] = useState(() => callbackNotice(params.get("provider"), params.get("error")))
    const socialSignIn = async (provider: SocialProvider) => {
        if (pending) return
        setNotice("")
        setPending(provider)
        try {
            const path = signup ? "/sign-up" : "/sign-in"
            const { error } = await authClient.signIn.social({
                provider,
                callbackURL: withInviteReturn("/success", next),
                errorCallbackURL: withInviteReturn(`${path}?provider=${provider}`, next),
            })
            if (error) {
                setNotice(error.code === "PROVIDER_NOT_FOUND"
                    ? `${providerNames[provider]} sign-in is unavailable. Please use another sign-in method.`
                    : `Unable to start ${providerNames[provider]} sign-in. Please try again.`)
                setPending(null)
            }
        } catch { setNotice("Unable to connect. Please try again."); setPending(null) }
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
                    router.push(withInviteReturn("/verify-email?email=" + encodeURIComponent(email), next))
                    return
                }
                setNotice(error.message || "Unable to continue. Please try again."); return
            }
            if (data?.user) {
                router.push(withInviteReturn(signup ? "/verify-email?email=" + encodeURIComponent(email) : "/success", next))
                router.refresh()
            }
            else setNotice("Unable to confirm authentication. Please try again.")
        } catch { setNotice("Unable to connect. Please try again.") }
        finally { setPending(null) }
    }
    if (codeRequest.sent) {
        return <EmailVerificationCard email={codeRequest.email} next={next} purpose="sign-in"
            onBackToLogin={() => setCodeRequest({ ...codeRequest, sent: false })} />
    }
    return (
        <section aria-label={signup ? "Create your Culio account" : "Log in to Culio"} className="w-full max-w-[360px] rounded-[24px] border border-[#e8e8e8] bg-[#f7f7f7] p-1 shadow-sm">
            <div className="rounded-[20px] border border-[#e8e8e8] bg-white px-7 pb-8 pt-8 shadow-sm">
                <Link href={marketingHref("/")} aria-label="Culio home"><Image src="/assets/culio-logo-icon.svg" width={44} height={44} alt="Culio" className="mx-auto mb-5" priority /></Link>
                <h2 className="text-center text-xl font-medium tracking-tight">{signup ? "Welcome to Culio" : "Welcome back"}</h2>
                <p className="mt-2 text-center text-sm text-[#888]">{signup ? "Better conversations start here." : usingCode ? "We’ll email you a one-time sign-in code." : "Log in with your email and password."}</p>
                <div className="mt-7 grid gap-3">
                    {(["google", "microsoft"] as const).map(provider => (
                        <div key={provider} className="relative">
                            {!signup && lastLoginMethod === provider && <LastLoginBadge />}
                            <button
                                type="button"
                                onClick={() => socialSignIn(provider)}
                                disabled={Boolean(pending)}
                                aria-busy={pending === provider}
                                className="flex h-11 w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-[#e8e8e8] bg-white text-sm transition-colors hover:bg-[#f6f6f6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                            >
                                {provider === "google" ? <FcGoogle aria-hidden="true" className="size-5 shrink-0" /> : <MicrosoftLogo />}
                                {pending === provider ? `Connecting to ${providerNames[provider]}…` : `Continue with ${providerNames[provider]}`}
                            </button>
                        </div>
                    ))}
                </div>
                <div className="my-6 flex items-center gap-3 text-[11px] text-[#aaa]"><span className="flex-1 border-t border-dashed border-[#ddd]" />or<span className="flex-1 border-t border-dashed border-[#ddd]" /></div>
                {emailOpen ? (
                    <form method="post" onSubmit={submit} className="space-y-2">
                        <label className="relative block rounded-xl border border-[#e8e8e8] px-3 py-2 focus-within:border-[#ff7633]">
                            {!signup && lastLoginMethod === emailMethod && <LastLoginBadge />}
                            <span className="block text-xs">Email</span>
                            <input name="email" required autoComplete="email" type="email" defaultValue={codeRequest.email} autoFocus={Boolean(codeRequest.email)} placeholder="example@culio.co" className="mt-0.5 w-full select-text bg-transparent text-sm outline-none placeholder:text-[#999]" />
                        </label>
                        {!usingCode && (
                            <label className="block rounded-xl border border-[#e8e8e8] px-3 py-2 focus-within:border-[#ff7633]">
                                <span className="block text-xs">Password</span>
                                <span className="flex items-center gap-2">
                                    <input name="password" required minLength={signup ? 8 : undefined} maxLength={128} autoComplete={signup ? "new-password" : "current-password"} type={showPassword ? "text" : "password"} placeholder="Enter your password" className="mt-0.5 min-w-0 flex-1 select-text bg-transparent text-sm outline-none placeholder:text-[#999]" />
                                    <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)} className="cursor-pointer rounded p-1 text-[#888] focus-visible:outline-2 focus-visible:outline-primary">{showPassword ? <IconEyeOff size={16} /> : <IconEye size={16} />}</button>
                                </span>
                            </label>
                        )}
                        {!signup && !usingCode && <p className="pt-2 text-right text-[11px] text-[#777]">Forgot password? <Link href="/forgot-password" className="text-[#333] hover:underline">Reset</Link></p>}
                        <Button type="submit" disabled={Boolean(pending)} loading={pending === "email"} variant="bevel" className="mt-4 h-11 w-full text-sm">{usingCode ? "Continue with email" : signup ? "Create account" : "Log in"}</Button>
                        {!signup && (
                            <button type="button" disabled={Boolean(pending)}
                                onClick={() => {
                                    setEmailMethod(usingCode ? "email" : "email-code")
                                    setShowPassword(false)
                                    setNotice("")
                                }}
                                className="h-11 w-full cursor-pointer rounded-xl border border-[#e8e8e8] bg-white text-sm font-medium text-[#333] hover:bg-[#f6f6f6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60">
                                {usingCode ? "Use password instead" : "Use email code instead"}
                            </button>
                        )}
                    </form>
                ) : <div className="relative">
                    {!signup && lastLoginMethod === "email" && <LastLoginBadge />}
                    <Button type="button" variant="bevel" disabled={Boolean(pending)} onClick={() => setEmailOpen(true)} className="h-11 w-full text-sm">Use Email &amp; Password</Button>
                </div>}
                <p className="mt-5 text-center text-[11px] leading-relaxed text-[#999]">By continuing, you agree to Culio&apos;s <Link href={marketingHref("/terms")} target="_blank" rel="noopener noreferrer" className="text-[#555] hover:underline">Terms of Service</Link> and acknowledge the <Link href={marketingHref("/privacy")} target="_blank" rel="noopener noreferrer" className="text-[#555] hover:underline">Privacy Policy</Link>.</p>
                {notice && <p role="alert" className="mt-4 text-center text-xs font-medium leading-relaxed text-red-600">{notice}</p>}
            </div>
            <p className="py-4 text-center text-xs text-[#888]">{signup ? "Already have an account?" : "Don’t have an account?"} <Link href={withInviteReturn(signup ? "/sign-in" : "/sign-up", next)} className="text-[#ff651f] hover:underline">{signup ? "Log in" : "Sign up"}</Link></p>
        </section>
    )
}

