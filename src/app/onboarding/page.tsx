import { redirect } from "next/navigation"
import { fetchAuthQuery, isAuthenticated } from "@/lib/auth-server"
import { api } from "../../../convex/_generated/api"
import BusinessOnboarding from "@/components/onboarding/business-onboarding"

export default async function OnboardingPage({
    searchParams,
}: {
    searchParams: Promise<{ step?: string; preview?: string }>
}) {
    if (!(await isAuthenticated())) redirect("/sign-in")
    const user = await fetchAuthQuery(api.auth.getCurrentUser)
    if (!user) redirect("/sign-in")
    if (!user.emailVerified) redirect(`/verify-email?email=${encodeURIComponent(user.email)}`)
    const { step, preview } = await searchParams
    if (step === "5" || (step === "4" && preview === "1")) redirect("/activate")
    const progress = await fetchAuthQuery(api.onboarding.getMine)
    return (
        <BusinessOnboarding
            key={user._id}
            userId={user._id}
            email={user.email}
            initial={progress}
            image={user.image}
            step={step === "2" ? 2 : step === "3" ? 3 : step === "4" ? 4 : 1}
        />
    )
}
