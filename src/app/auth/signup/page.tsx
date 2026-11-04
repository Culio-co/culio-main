"use client"

import Image from "next/image"
import { authClient } from "@/lib/auth-client"
import { useRouter } from "next/navigation"
import type { FormEvent } from "react"
import HalftoneBackground from "@/components/common/halftone-background"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { useState } from "react"
import { IconEye, IconEyeOff } from "@tabler/icons-react"
import { FcGoogle } from "react-icons/fc"
import { FaFacebook } from "react-icons/fa"

const benefits = [
    { icon: "/assets/icons/capture-qualify-leads.png", title: "Capture and qualify leads", description: "Turn WhatsApp messages, QR codes, ads, and website enquiries into organized customer conversations." },
    { icon: "/assets/icons/bring-customers-back.png", title: "Bring customers back", description: "Send targeted promos, reminders, and winback campaigns to customers who have not visited in a while." },
    { icon: "/assets/icons/manage-enquiries.png", title: "Manage every enquiry", description: "Keep WhatsApp replies, follow-ups, bookings, quotes, and team handoffs in one shared inbox." },
]

export default function SignupPage() {
    const router = useRouter()
    const [googlePending, setGooglePending] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [emailMode, setEmailMode] = useState(false)
    const [showPassword, setShowPassword] = useState(false)
    const [notice, setNotice] = useState("")
    const googleSignin = async () => {
        if (googlePending || submitting) return
        setNotice("")
        setGooglePending(true)
        try {
            const { error } = await authClient.signIn.social({ provider: "google", callbackURL: "/auth/success", errorCallbackURL: "/auth/signup?error=google" })
            if (error) { setNotice(error.message || "Unable to start Google sign-in."); setGooglePending(false) }
        } catch { setNotice("Unable to connect to Google sign-in. Please try again."); setGooglePending(false) }
    }
    const unavailable = () => setNotice("This sign-in provider is not connected yet. Please use email or Google.")

    const signup = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (submitting || googlePending) return
        const form = new FormData(event.currentTarget)
        const email = String(form.get("email") ?? "").trim()
        const password = String(form.get("password") ?? "")
        setNotice("")
        setSubmitting(true)
        try {
            const { data, error } = await authClient.signUp.email({ email, password, name: email.split("@")[0] })
            if (error) { setNotice(error.message || "Unable to create your account. Please try again."); return }
            if (data?.user) { router.push("/auth/success"); router.refresh() }
            else setNotice("Unable to confirm signup. Please try again.")
        } catch { setNotice("Unable to connect. Please try again.") }
        finally { setSubmitting(false) }
    }

    return (
        <div className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden bg-white px-6 py-10 text-[#111] sm:px-10">
            <HalftoneBackground />
            <div className="grid w-full max-w-5xl items-center gap-12 md:grid-cols-[1.15fr_1fr] md:gap-16 lg:gap-24">
                <section className="order-2 mx-auto w-full max-w-md md:order-1">
                    <h1 className="max-w-sm text-xl font-medium leading-snug tracking-tight lg:text-2xl">Culio helps businesses turn conversations into customers</h1>
                    <div className="mt-9 space-y-7">
                        {benefits.map(({ icon, title, description }) => (
                            <div key={title}>
                                <h2 className="flex items-center gap-2 text-sm font-medium"><Image src={icon} alt="" width={20} height={20} className="size-5 shrink-0 object-contain" />{title}</h2>
                                <p className="mt-1.5 text-sm leading-relaxed text-[#777]">{description}</p>
                            </div>
                        ))}
                    </div>
                </section>
                <section aria-label="Create your Culio account" className="order-1 mx-auto w-full max-w-sm rounded-[24px] border border-[#e8e8e8] bg-[#f7f7f7] p-1 shadow-sm md:order-2">
                    <div className="rounded-[20px] border border-[#e8e8e8] bg-white px-6 pb-8 pt-8 shadow-sm sm:px-8">
                        <Link href="/" aria-label="Culio home" className="mx-auto mb-5 block w-11"><Image src="/assets/culio-logo-icon.svg" width={44} height={44} alt="Culio" priority /></Link>
                        <h2 className="text-center text-xl font-medium tracking-tight">Welcome to Culio</h2>
                        <p className="mt-1 text-center text-sm leading-5 text-[#888]">Your restaurant is a sign-up away.<br />Let&apos;s get you started below.</p>
                        <div className="mt-6 space-y-2">
                            <button type="button" onClick={googleSignin} disabled={googlePending || submitting} aria-busy={googlePending} className="disabled:cursor-wait disabled:opacity-60 flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#e8e8e8] text-xs transition-colors hover:bg-[#f6f6f6] focus-visible:outline-2 focus-visible:outline-primary"><FcGoogle className="size-5" />Continue with Google</button>
                            <button type="button" onClick={unavailable} className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#e8e8e8] text-xs transition-colors hover:bg-[#f6f6f6] focus-visible:outline-2 focus-visible:outline-primary"><FaFacebook className="size-5 text-[#1877f2]" />Continue with Facebook</button>
                            <button type="button" onClick={unavailable} className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#e8e8e8] text-xs transition-colors hover:bg-[#f6f6f6] focus-visible:outline-2 focus-visible:outline-primary"><span aria-hidden="true" className="grid size-4 grid-cols-2 gap-0.5"><span className="bg-[#f25022]" /><span className="bg-[#7fba00]" /><span className="bg-[#00a4ef]" /><span className="bg-[#ffb900]" /></span>Continue with Microsoft</button>
                        </div>
                        <div className="my-6 border-t border-dashed border-[#ddd]" />
                        {emailMode ? (
                            <form onSubmit={signup} className="space-y-4">
                                <label htmlFor="signup-email" className="block rounded-xl border border-[#e8e8e8] px-3 py-2 transition-colors focus-within:border-[#ff7633] focus-within:ring-1 focus-within:ring-[#ff7633]/10">
                                    <span className="block text-xs">Email</span>
                                    <input id="signup-email" name="email" required type="email" autoComplete="email" autoFocus placeholder="example@culio.co" className="mt-0.5 block w-full select-text bg-transparent text-sm outline-none placeholder:text-[#999]" />
                                </label>
                                <div className="rounded-xl border border-[#e8e8e8] px-3 py-2 transition-colors focus-within:border-[#ff7633] focus-within:ring-1 focus-within:ring-[#ff7633]/10">
                                    <label htmlFor="signup-password" className="block text-xs">Password</label>
                                    <div className="flex items-center gap-2">
                                        <input id="signup-password" name="password" required type={showPassword ? "text" : "password"} minLength={8} maxLength={128} autoComplete="new-password" aria-describedby="password-hint" placeholder="Enter your password" className="mt-0.5 block min-w-0 flex-1 select-text bg-transparent text-sm outline-none placeholder:text-[#999]" />
                                        <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)} className="cursor-pointer rounded p-1 text-[#777] hover:text-[#111] focus-visible:outline-2 focus-visible:outline-primary">{showPassword ? <IconEyeOff size={16} stroke={1.5} /> : <IconEye size={16} stroke={1.5} />}</button>
                                    </div>
                                </div>
                                <p id="password-hint" className="text-xs text-[#888]">Use at least 8 characters.</p>
                                <p className="text-center text-[11px] leading-relaxed text-[#888]">
                                    By continuing, you agree to Culio&apos;s <Link href="/terms" target="_blank" rel="noopener noreferrer" className="font-medium text-[#555] hover:underline">Terms of Service</Link> and acknowledge the <Link href="/privacy" target="_blank" rel="noopener noreferrer" className="font-medium text-[#555] hover:underline">Privacy Policy</Link>.
                                </p>
                                <Button type="submit" loading={submitting} variant="bevel" className="h-10 w-full text-xs">Create account</Button>
                                <button type="button" onClick={() => { setEmailMode(false); setNotice("") }} className="block w-full cursor-pointer text-center text-xs text-[#777] hover:text-[#111]">Back to signup options</button>
                            </form>
                        ) : <Button type="button" variant="bevel" onClick={() => { setEmailMode(true); setNotice("") }} className="h-10 w-full text-xs">Use Email &amp; Password</Button>}
                        {notice && <p role="status" className="mt-4 text-center text-xs leading-relaxed text-[#777]">{notice}</p>}
                    </div>
                    <p className="py-4 text-center text-xs text-[#888]">Already have an account? <Link href="/auth/signin" className="text-[#ff651f] hover:underline">Log in</Link></p>
                </section>
            </div>
        </div>
    )
}
