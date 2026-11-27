import { redirect } from "next/navigation"
import { fetchAuthQuery, isAuthenticated } from "@/lib/auth-server"
import { api } from "../../../convex/_generated/api"
import BusinessOnboarding from "@/components/onboarding/business-onboarding"

export default async function OnboardingPage({
    searchParams,
}: {
    searchParams: Promise<{ step?: string }>
}) {
    if (!(await isAuthenticated())) redirect("/sign-in")
    const user = await fetchAuthQuery(api.auth.getCurrentUser)
    if (!user) redirect("/sign-in")
    if (!user.emailVerified) redirect(`/verify-email?email=${encodeURIComponent(user.email)}`)
    const progress = await fetchAuthQuery(api.onboarding.getMine)
    const { step } = await searchParams
    if (step === "5") redirect("/onboarding?step=4")
    return (
        <BusinessOnboarding
            userId={user._id}
            initial={progress}
            name={user.name}
            step={step === "2" ? 2 : step === "3" ? 3 : step === "4" ? 4 : 1}
        />
    )
}
