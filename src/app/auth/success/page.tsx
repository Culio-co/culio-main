import { inviteReturn, withInviteReturn } from "@/lib/invite-return";
import { isAuthenticated, fetchAuthQuery } from "@/lib/auth-server";
import { api } from "../../../../convex/_generated/api";
import { redirect } from "next/navigation";
export default async function SuccessPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
    const next = inviteReturn((await searchParams).next);
    if (!(await isAuthenticated())) redirect(withInviteReturn("/auth/signin", next));
    const user = await fetchAuthQuery(api.auth.getCurrentUser);
    if (!user) redirect(withInviteReturn("/auth/signin", next));
    if (!user.emailVerified) redirect(withInviteReturn("/auth/verify-email?email=" + encodeURIComponent(user.email), next));
    if (next) redirect(next);
    const onboarding = await fetchAuthQuery(api.onboarding.getMine);
    if (!onboarding?.completedAt) redirect("/onboarding");
    redirect("/dashboard");
}
