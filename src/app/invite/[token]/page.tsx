import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { fetchAuthQuery, isAuthenticated } from "@/lib/auth-server"
import { withInviteReturn } from "@/lib/invite-return"
import { api } from "../../../../convex/_generated/api"
import { AcceptInvitation } from "./accept"

export const metadata = { title: "Join a workspace", robots: { index: false, follow: false }, referrer: "no-referrer" }

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!/^[a-f0-9-]{72}$/.test(token)) notFound()
  const next = "/invite/" + token
  const user = await isAuthenticated() ? await fetchAuthQuery(api.auth.getCurrentUser) : null
  if (user && !user.emailVerified) redirect(withInviteReturn("/auth/verify-email?email=" + encodeURIComponent(user.email), next))
  return <main className="grid min-h-dvh place-items-center p-5">
    <section className="w-full max-w-md space-y-4 rounded-xl border bg-card p-6">
      <h1 className="text-xl font-semibold">Join a Culio workspace</h1>
      {user ? <AcceptInvitation token={token} email={user.email} signIn={withInviteReturn("/auth/signin", next)} /> : <>
        <p className="text-sm text-muted-foreground">Sign in or create an account using the email address that received your invitation.</p>
        <div className="flex gap-4 text-sm font-medium">
          <Link className="underline" href={withInviteReturn("/auth/signin", next)}>Sign in</Link>
          <Link className="underline" href={withInviteReturn("/auth/signup", next)}>Create an account</Link>
        </div>
      </>}
    </section>
  </main>
}
