"use client"

import Image from "next/image"
import Link from "next/link"
import { useState, type FormEvent } from "react"
import { IconEye, IconEyeOff } from "@tabler/icons-react"
import { authClient } from "@/lib/auth-client"
import { Button } from "@/components/ui/button"
import HalftoneBackground from "@/components/common/halftone-background"

export default function PasswordRecoveryCard({ reset = false, token, invalid = false }: { reset?: boolean; token?: string; invalid?: boolean }) {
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
        if (reset && form.get("password") !== form.get("confirmPassword")) { setNotice("Your passwords do not match."); return }
        setPending(true)
        try {
            const { error } = reset
                ? await authClient.resetPassword({ token: token!, newPassword: String(form.get("password")) })
                : await authClient.requestPasswordReset({ email: email.trim(), redirectTo: `${window.location.origin}/auth/reset-password` })
            if (error) { setNotice(reset ? "This reset link is invalid or has expired. Please request a new one." : "Unable to send the request. Please try again shortly."); return }
            setComplete(true)
        } catch { setNotice("Unable to connect. Please try again.") }
        finally { setPending(false) }
    }
    const field = "block rounded-xl border border-[#e8e8e8] px-3 py-2 focus-within:border-[#ff7633]"
    const input = "mt-0.5 block w-full min-w-0 select-text bg-transparent text-sm outline-none placeholder:text-[#999]"
    return (
        <div className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden bg-white px-6 py-12 text-[#111]">
            <HalftoneBackground />
            <section className="w-full max-w-[360px] rounded-[24px] border border-[#e8e8e8] bg-[#f7f7f7] p-1 shadow-sm">
                <div className="rounded-[20px] border border-[#e8e8e8] bg-white px-7 pb-8 pt-8 shadow-sm">
                    <Link href="/" aria-label="Culio home"><Image src="/assets/culio-logo-icon.svg" width={44} height={44} alt="Culio" className="mx-auto mb-5" priority /></Link>
                    <h1 className="text-center text-xl font-medium tracking-tight">{complete ? reset ? "Password updated" : "Check your inbox" : unusable ? "Link unavailable" : reset ? "Set a new password" : "Forgot your password?"}</h1>
                    <p className="mt-2 text-center text-sm leading-relaxed text-[#888]">{complete ? reset ? "Your password has been changed. Log in with your new password." : "If an account exists for this email, you’ll receive a password-reset link. Check your spam folder too." : unusable ? "This reset link is missing, invalid, or expired. Request a new link to continue." : reset ? "Choose a new password for your Culio account." : "Enter your email and we’ll send you a link to reset your password."}</p>
                    {!complete && !unusable && <form onSubmit={submit} className="mt-7 space-y-3">
                        {reset ? <>
                            <div className={field}>
                                <label htmlFor="new-password" className="text-xs">New password</label>
                                <div className="flex items-center gap-2">
                                    <input id="new-password" name="password" type={showPassword ? "text" : "password"} required minLength={8} maxLength={128} autoComplete="new-password" aria-describedby="reset-password-hint" className={input} placeholder="Enter a new password" />
                                    <button type="button" aria-label={showPassword ? "Hide passwords" : "Show passwords"} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)} className="cursor-pointer rounded p-1 text-[#888] focus-visible:outline-2 focus-visible:outline-primary">{showPassword ? <IconEyeOff size={16} /> : <IconEye size={16} />}</button>
                                </div>
                            </div>
                            <label className={field}><span className="block text-xs">Confirm password</span><input name="confirmPassword" type={showPassword ? "text" : "password"} required minLength={8} maxLength={128} autoComplete="new-password" className={input} placeholder="Enter your password again" /></label>
                            <p id="reset-password-hint" className="text-xs text-[#888]">Use between 8 and 128 characters.</p>
                        </> : <label className={field}><span className="block text-xs">Email</span><input name="email" type="email" required autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} className={input} placeholder="example@culio.co" /></label>}
                        <Button type="submit" variant="bevel" loading={pending} className="mt-4 h-11 w-full text-sm">{reset ? "Reset password" : "Send reset link"}</Button>
                    </form>}
                    {notice && <p role="alert" className="mt-4 text-center text-xs font-medium leading-relaxed text-red-600">{notice} {reset && <Link href="/auth/forgot-password" className="underline">Request a new link</Link>}</p>}
                    {complete && reset && <Link href="/auth/signin" className="button-bevel mt-7 flex h-11 items-center justify-center text-sm">Back to login</Link>}
                    {unusable && <Link href="/auth/forgot-password" className="button-bevel mt-7 flex h-11 items-center justify-center text-sm">Request a new link</Link>}
                    {complete && !reset && <button type="button" onClick={() => { setComplete(false); setNotice("") }} className="mt-6 w-full cursor-pointer text-center text-xs text-[#777] hover:underline">Try another email</button>}
                </div>
                <p className="py-4 text-center text-xs text-[#888]">Remember your password? <Link href="/auth/signin" className="text-[#ff651f] hover:underline">Log in</Link></p>
            </section>
        </div>
    )
}
