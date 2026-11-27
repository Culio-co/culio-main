"use client"

import Link from "next/link"
import { useEffect, useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { IconClipboard, IconMailOpened } from "@tabler/icons-react"
import { withInviteReturn } from "@/lib/invite-return"
import { authClient } from "@/lib/auth-client"
import { Button } from "@/components/ui/button"

type CodeCardProps = { email: string; next?: string } & (
    | { purpose: "sign-in"; onBackToLogin: () => void }
    | { purpose: "email-verification"; onBackToLogin?: never }
)

export default function EmailVerificationCard({ email, next, purpose, onBackToLogin }: CodeCardProps) {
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
        const timer = window.setTimeout(() => setCooldown(value => value - 1), 1000)
        return () => window.clearTimeout(timer)
    }, [cooldown])
    const updateCode = (value: string) => { setCode(value.replace(/\D/g, "").slice(0, 6)); setError("") }
    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (pending || resending || code.length !== 6) return
        setPending(true); setError(""); setNotice("")
        try {
            const { error: failure } = signingIn
                ? await authClient.signIn.emailOtp({ email, otp: code })
                : await authClient.emailOtp.verifyEmail({ email, otp: code })
            if (failure) {
                if (failure.code === "INVALID_OTP" || failure.code === "OTP_EXPIRED") {
                    setError("That code is incorrect or has expired. Check your latest email or request a new code.")
                } else {
                    setError(failure.message || "Unable to confirm the code. Please try again.")
                }
                return
            }
            router.push(withInviteReturn("/auth/success", next)); router.refresh()
        } catch { setError("Unable to connect. Please try again.") }
        finally { setPending(false) }
    }
    const resend = async () => {
        if (cooldown > 0 || resending || pending) return
        setResending(true); setError(""); setNotice("")
        try {
            const { error: failure } = await authClient.emailOtp.sendVerificationOtp({ email, type: purpose })
            if (failure) { setError("Unable to resend right now. Please wait a moment and try again."); return }
            setCooldown(60); setCode(""); setNotice("A new code has been requested. Check your inbox.")
        } catch { setError("Unable to connect. Please try again.") }
        finally { setResending(false) }
    }
    const paste = async () => {
        try { updateCode(await navigator.clipboard.readText()) }
        catch { setError("Paste the code directly into the OTP field.") }
    }
    return (
        <section aria-label={signingIn ? "Log in with an email code" : "Verify your email"} className="w-full max-w-[360px] rounded-[24px] border border-[#e8e8e8] bg-[#f7f7f7] p-1 shadow-sm">
            <div className="rounded-[20px] border border-[#e8e8e8] bg-white px-7 pb-8 pt-8 shadow-sm">
                <div aria-hidden="true" className="button-bevel mx-auto mb-6 flex size-14 items-center justify-center"><IconMailOpened size={30} stroke={1.5} /></div>
                <h1 className="text-center text-lg font-medium tracking-tight">Check your inbox</h1>
                <p className="mt-2 text-center text-xs leading-relaxed text-[#666]">{!email ? "Request a code to continue." : signingIn
                    ? "If this email belongs to a verified account, you’ll receive a six-digit sign-in code. It expires in 10 minutes."
                    : "Enter the six-digit verification code we sent to your email."}</p>
                {email && <>
                    <p className="mt-2 break-all text-center text-[11px] text-[#888]">{email}</p>
                    <form method="post" onSubmit={submit} className="mt-6 space-y-4">
                        <div className="rounded-xl border border-[#e8e8e8] px-3 py-2 focus-within:border-[#ff7633]">
                            <label htmlFor="email-otp" className="block text-xs">{signingIn ? "Sign-in code" : "Verification code"}</label>
                            <div className="flex items-center gap-2">
                                <input id="email-otp" name="otp" type="text" inputMode="numeric" autoComplete="one-time-code" autoFocus={signingIn} required value={code.match(/.{1,3}/g)?.join("-") ?? ""} onChange={event => updateCode(event.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? "otp-error" : undefined} placeholder="XXX-XXX" className="mt-0.5 min-w-0 flex-1 select-text bg-transparent text-sm tracking-wider outline-none placeholder:text-[#999]" />
                                <button type="button" onClick={paste} aria-label="Paste verification code" className="cursor-pointer rounded p-1 text-[#777] focus-visible:outline-2 focus-visible:outline-primary"><IconClipboard size={18} stroke={1.5} /></button>
                            </div>
                        </div>
                        <Button type="submit" variant="bevel" loading={pending} disabled={pending || code.length !== 6 || resending} className="h-11 w-full text-xs">{signingIn ? "Log in" : "Verify Email"}</Button>
                    </form>
                </>}
                {error && <p id="otp-error" role="alert" className="mt-4 text-center text-xs leading-relaxed text-red-600">{error}</p>}
                {notice && <p role="status" className="mt-4 text-center text-xs leading-relaxed text-[#777]">{notice}</p>}
                {signingIn && <button type="button" onClick={onBackToLogin} disabled={pending || resending} className="mx-auto mt-4 block w-fit cursor-pointer rounded text-xs text-[#555] hover:underline focus-visible:outline-2 focus-visible:outline-primary">Back to login</button>}
                {!email && !signingIn && <Link href={withInviteReturn("/auth/signup", next)} className="button-bevel mt-6 flex h-11 items-center justify-center text-xs">Back to signup</Link>}
            </div>
            {email && <p className="px-3 py-4 text-center text-xs text-[#888]">Didn&apos;t receive the code? <button type="button" onClick={resend} disabled={cooldown > 0 || resending || pending} className="cursor-pointer text-[#ff651f] hover:underline disabled:cursor-default disabled:text-[#aaa] disabled:no-underline">{resending ? "Sending…" : cooldown > 0 ? `Resend in ${cooldown}s` : "Resend Code"}</button></p>}
        </section>
    )
}
