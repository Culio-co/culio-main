import { isAuthenticated, fetchAuthQuery } from "@/lib/auth-server";
import { api } from "../../../../convex/_generated/api";
import { redirect } from "next/navigation";
export default async function SuccessPage() {
    if (!(await isAuthenticated())) redirect("/auth/signin");
    const user = await fetchAuthQuery(api.auth.getCurrentUser);
    if (!user) redirect("/auth/signin");
    if (!user.emailVerified) redirect(`/auth/verify-email?email=${encodeURIComponent(user.email)}`);
    const onboarding = await fetchAuthQuery(api.onboarding.getMine);
    if (!onboarding?.completedAt) redirect("/onboarding");
    redirect("/dashboard");
}
