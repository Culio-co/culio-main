"use client"

import Image from "next/image"
import Link from "next/link"
import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { authClient } from "@/lib/auth-client"
import { FcGoogle } from "react-icons/fc"
import { FaFacebook } from "react-icons/fa"
import { IconEye, IconEyeOff } from "@tabler/icons-react"
import HalftoneBackground from "@/components/common/halftone-background"
import { Button } from "@/components/ui/button"

export default function SigninPage() {
    const router = useRouter()
    const [googlePending, setGooglePending] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [email, setEmail] = useState("")
    const [password, setPassword] = useState("")
    const [showPassword, setShowPassword] = useState(false)
    const [notice, setNotice] = useState("")
    const googleSignin = async () => {
        if (googlePending || submitting) return
        setNotice("")
        setGooglePending(true)
        try {
            const { error } = await authClient.signIn.social({ provider: "google", callbackURL: "/auth/success", errorCallbackURL: "/auth/signin?error=google" })
            if (error) { setNotice(error.message || "Unable to start Google sign-in."); setGooglePending(false) }
        } catch { setNotice("Unable to connect to Google sign-in. Please try again."); setGooglePending(false) }
    }
    const unavailable = () => setNotice("This sign-in provider is not connected yet. Please use email or Google.")
    const signin = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (submitting || googlePending) return
        setNotice("")
        setSubmitting(true)
        try {
            const { data, error } = await authClient.signIn.email({ email: email.trim(), password })
            if (error) { setNotice(error.message || "Unable to log in. Please check your email and password."); return }
            if (data?.user) { router.push("/auth/success"); router.refresh() }
            else setNotice("Unable to confirm login. Please try again.")
        } catch { setNotice("Unable to connect. Please try again.") }
        finally { setSubmitting(false) }
    }
    const socialClass = "flex h-9 flex-1 cursor-pointer items-center justify-center rounded-lg border border-[#e8e8e8] transition-colors hover:bg-[#f6f6f6] focus-visible:outline-2 focus-visible:outline-primary"
    const fieldClass = "block rounded-xl border border-[#e8e8e8] px-3 py-2 transition-colors focus-within:border-[#ff7633] focus-within:ring-1 focus-within:ring-[#ff7633]/10"

    return (
        <div className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden bg-white px-6 py-12 text-[#111]">
            <HalftoneBackground />
            <section aria-label="Log in to Culio" className="w-full max-w-[360px] rounded-[24px] border border-[#e8e8e8] bg-[#f7f7f7] p-1 shadow-sm">
                <div className="rounded-[20px] border border-[#e8e8e8] bg-white px-7 pb-8 pt-8 shadow-sm">
                    <Link href="/" aria-label="Culio home" className="mx-auto mb-5 block w-11"><Image src="/assets/culio-logo-icon.svg" width={44} height={44} alt="Culio" priority /></Link>
                    <h1 className="text-center text-base font-medium tracking-tight">Login to your account</h1>
                    <div className="mt-5 flex gap-2">
                        <button type="button" aria-label="Continue with Google" onClick={googleSignin} disabled={googlePending || submitting} aria-busy={googlePending} className={socialClass}><FcGoogle className="size-5" /></button>
                        <button type="button" aria-label="Continue with Facebook" onClick={unavailable} className={socialClass}><FaFacebook className="size-5 text-[#1877f2]" /></button>
                        <button type="button" aria-label="Continue with Microsoft" onClick={unavailable} className={socialClass}><span aria-hidden="true" className="grid size-4 grid-cols-2 gap-0.5"><span className="bg-[#f25022]" /><span className="bg-[#7fba00]" /><span className="bg-[#00a4ef]" /><span className="bg-[#ffb900]" /></span></button>
                    </div>
                    <div className="my-5 border-t border-dashed border-[#ddd]" />
                    <form onSubmit={signin}>
                        <div className="space-y-2">
                            <label className={fieldClass} htmlFor="signin-email">
                                <span className="block text-xs">Email</span>
                                <input id="signin-email" name="email" required type="email" autoComplete="email" placeholder="example@culio.co" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-0.5 block w-full select-text bg-transparent text-sm outline-none placeholder:text-[#999]" />
                            </label>
                            <div className={fieldClass}>
                                <label htmlFor="signin-password" className="block text-xs">Password</label>
                                <div className="flex items-center gap-2">
                                    <input id="signin-password" name="password" required type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-0.5 block min-w-0 flex-1 select-text bg-transparent text-sm outline-none placeholder:text-[#999]" />
                                    <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)} className="cursor-pointer rounded p-1 text-[#777] hover:text-[#111] focus-visible:outline-2 focus-visible:outline-primary">{showPassword ? <IconEyeOff size={16} stroke={1.5} /> : <IconEye size={16} stroke={1.5} />}</button>
                                </div>
                            </div>
                        </div>
                        <p className="my-4 text-center text-[11px] text-[#999]">Forgot Password? <button type="button" onClick={() => setNotice("Password reset is not connected yet.")} className="cursor-pointer text-[#333] hover:underline">Reset</button></p>
                        <p className="mb-4 text-center text-[11px] leading-relaxed text-[#888]">
                            By continuing, you agree to Culio&apos;s <Link href="/terms" target="_blank" rel="noopener noreferrer" className="font-medium text-[#555] hover:underline">Terms of Service</Link> and acknowledge the <Link href="/privacy" target="_blank" rel="noopener noreferrer" className="font-medium text-[#555] hover:underline">Privacy Policy</Link>.
                        </p>
                        <Button type="submit" loading={submitting} variant="bevel" disabled={!email.trim() || !password} className="mt-2 h-10 w-full text-xs">Log in</Button>
                    </form>
                    {notice && <p role="alert" className="mt-4 text-center text-xs font-medium leading-relaxed text-red-600">{notice}</p>}
                </div>
                <p className="py-4 text-center text-xs text-[#888]">Don&apos;t have an account? <Link href="/auth/signup" className="text-[#ff651f] hover:underline">Sign Up</Link></p>
            </section>
        </div>
    )
}
