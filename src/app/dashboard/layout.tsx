import { cache } from "react"
import { redirect } from "next/navigation"
import { requireVerifiedUser } from "@/lib/require-verified-user"
import { fetchAuthQuery, fetchAuthMutation } from "@/lib/auth-server"
import { DashboardShell } from "@/components/dashboard/shell/dashboard-shell"
import { api } from "../../../convex/_generated/api"
import "./responsive.css"

// Share one clock snapshot across the server render and hydration.
const requestTime = cache(() => Date.now())

export const metadata = { robots: { index: false, follow: false } }
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireVerifiedUser()
  let workspace = await fetchAuthQuery(api.workspace.queries.current, {})
  if (!workspace.active) {
    if (!(await fetchAuthMutation(api.workspace.mutations.bootstrap, {}))) redirect("/onboarding")
    workspace = await fetchAuthQuery(api.workspace.queries.current, {})
  }
  return (
    <DashboardShell initial={workspace} initialTime={requestTime()} profileImage={user.image}>
      {children}
    </DashboardShell>
  )
}
