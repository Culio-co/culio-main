"use client"

import Image from "next/image"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { authClient } from "@/lib/auth-client"
import { Button } from "@/components/ui/button"

export default function TemporaryDashboard({ email }: { email: string }) {
    const router = useRouter()
    const [pending, setPending] = useState(false)
    const [error, setError] = useState("")

    async function logout() {
        if (pending) return
        setPending(true)
        setError("")
        try {
            const result = await authClient.signOut()
            if (result.error) {
                setError("Unable to log out. Please try again.")
                setPending(false)
                return
            }
            router.replace("/auth/signin")
            router.refresh()
        } catch {
            setError("Unable to connect. Please try again.")
            setPending(false)
        }
    }

    return (
        <main className="min-h-dvh bg-[#fafafa] text-black">
            <header className="flex items-center justify-between gap-4 border-b border-[#e8e8e8] bg-white px-6 py-4 sm:px-10">
                <div className="flex items-center gap-2">
                    <Image src="/assets/culio-logo-icon.svg" width={30} height={30} alt="" />
                    <span className="text-xl font-semibold tracking-tight">Culio</span>
                </div>
                <Button variant="bevel" onClick={logout} disabled={pending} aria-busy={pending}>
                    {pending ? "Logging out…" : "Log out"}
                </Button>
            </header>
            <section className="mx-auto max-w-3xl px-6 py-16 sm:py-24">
                <p className="mb-3 text-sm text-[#888]">Your workspace</p>
                <h1 className="text-3xl font-medium tracking-tight">Welcome to your dashboard</h1>
                <p className="mt-4 break-words text-sm text-[#666]">Signed in as {email}</p>
                <div className="mt-10 rounded-2xl border border-[#e8e8e8] bg-white p-6">
                    <h2 className="font-medium">You’re all set.</h2>
                    <p className="mt-2 text-sm leading-relaxed text-[#888]">This is your temporary dashboard. Your Culio workspace is coming soon.</p>
                </div>
                {error && <p role="alert" className="mt-5 text-sm text-red-600">{error}</p>}
            </section>
        </main>
    )
}
