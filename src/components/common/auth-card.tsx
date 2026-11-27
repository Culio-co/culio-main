"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { withInviteReturn } from "@/lib/invite-return"
import { authClient } from "@/lib/auth-client"
import type { FormEvent } from "react"
import { useState } from "react"
import { FcGoogle } from "react-icons/fc"
import { IconEye, IconEyeOff } from "@tabler/icons-react"
import { Button } from "@/components/ui/button"
import EmailVerificationCard from "./email-verification-card"

function LastLoginBadge() {
    return <span className="pointer-events-none absolute -top-2.5 right-3 z-10 rounded-md border border-orange-200 bg-orange-50 px-2 py-0.5 text-[10px] font-medium leading-none text-orange-700">Last logged in with</span>
}

export default function AuthCard({ signup, lastLoginMethod, next }: { signup: boolean; next?: string; lastLoginMethod?: "google" | "email" | "email-code" | null }) {
    const [emailOpen, setEmailOpen] = useState(!signup)
    const [emailMethod, setEmailMethod] = useState(lastLoginMethod === "email-code" ? "email-code" : "email")
    const [codeRequest, setCodeRequest] = useState({ email: "", sent: false })
    const usingCode = !signup && emailMethod === "email-code"
    const router = useRouter()
    const [showPassword, setShowPassword] = useState(false)
    const [pending, setPending] = useState<"google" | "email" | null>(null)
    const [notice, setNotice] = useState("")
    const googleSignin = async () => {
        if (pending) return
        setNotice("")
        setPending("google")
        try {
            const { error } = await authClient.signIn.social({ provider: "google", callbackURL: withInviteReturn("/auth/success", next), errorCallbackURL: withInviteReturn(signup ? "/auth/signup?error=google" : "/auth/signin?error=google", next) })
            if (error) { setNotice(error.message || "Unable to start Google sign-in."); setPending(null) }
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
                    router.push(withInviteReturn("/auth/verify-email?email=" + encodeURIComponent(email), next))
                    return
                }
                setNotice(error.message || "Unable to continue. Please try again."); return
            }
            if (data?.user) {
                router.push(withInviteReturn(signup ? "/auth/verify-email?email=" + encodeURIComponent(email) : "/auth/success", next))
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
                <Link href="/" aria-label="Culio home"><Image src="/assets/culio-logo-icon.svg" width={44} height={44} alt="Culio" className="mx-auto mb-5" priority /></Link>
                <h2 className="text-center text-xl font-medium tracking-tight">{signup ? "Welcome to Culio" : "Welcome back"}</h2>
                <p className="mt-2 text-center text-sm text-[#888]">{signup ? "Better conversations start here." : "Log in to your account."}</p>
                <div className="relative mt-7">
                    {!signup && lastLoginMethod === "google" && <LastLoginBadge />}
                <button type="button" onClick={googleSignin} disabled={Boolean(pending)} aria-busy={pending === "google"} className="disabled:opacity-60 flex h-11 w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-[#e8e8e8] bg-white text-sm transition-colors hover:bg-[#f6f6f6]"><FcGoogle className="size-5" />Continue with Google</button>
                </div>
                <div className="my-6 flex items-center gap-3 text-[11px] text-[#aaa]"><span className="flex-1 border-t border-dashed border-[#ddd]" />or<span className="flex-1 border-t border-dashed border-[#ddd]" /></div>
                {emailOpen ? (
                    <form method="post" onSubmit={submit} className="space-y-2">
                        {!signup && (
                            <fieldset disabled={Boolean(pending)} className="mb-4 flex rounded-xl bg-[#f3f3f3] p-1">
                                <legend className="sr-only">Email sign-in method</legend>
                                {(["email", "email-code"] as const).map(method => (
                                    <label key={method} className="flex min-h-9 flex-1 cursor-pointer items-center justify-center rounded-lg text-sm text-[#666] has-checked:bg-white has-checked:font-medium has-checked:text-[#222] has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-primary">
                                        <input type="radio" name="method" value={method} checked={emailMethod === method}
                                            onChange={() => { setEmailMethod(method); setNotice("") }} className="sr-only" />
                                        {method === "email" ? "Password" : "Email code"}
                                    </label>
                                ))}
                            </fieldset>
                        )}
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
                        {!signup && !usingCode && <p className="pt-2 text-right text-[11px] text-[#777]">Forgot password? <Link href="/auth/forgot-password" className="text-[#333] hover:underline">Reset</Link></p>}
                        <Button type="submit" disabled={Boolean(pending)} loading={pending === "email"} variant="bevel" className="mt-4 h-11 w-full text-sm">{usingCode ? "Send sign-in code" : signup ? "Create account" : "Log in"}</Button>
                    </form>
                ) : <div className="relative">
                    {!signup && lastLoginMethod === "email" && <LastLoginBadge />}
                    <Button type="button" variant="bevel" disabled={Boolean(pending)} onClick={() => setEmailOpen(true)} className="h-11 w-full text-sm">Use Email &amp; Password</Button>
                </div>}
                <p className="mt-5 text-center text-[11px] leading-relaxed text-[#999]">By continuing, you agree to Culio&apos;s <Link href="/terms" target="_blank" rel="noopener noreferrer" className="text-[#555] hover:underline">Terms of Service</Link> and acknowledge the <Link href="/privacy" target="_blank" rel="noopener noreferrer" className="text-[#555] hover:underline">Privacy Policy</Link>.</p>
                {notice && <p role="alert" className="mt-4 text-center text-xs font-medium leading-relaxed text-red-600">{notice}</p>}
            </div>
            <p className="py-4 text-center text-xs text-[#888]">{signup ? "Already have an account?" : "Don’t have an account?"} <Link href={withInviteReturn(signup ? "/auth/signin" : "/auth/signup", next)} className="text-[#ff651f] hover:underline">{signup ? "Log in" : "Sign up"}</Link></p>
        </section>
    )
}

