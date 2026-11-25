import { requireVerifiedUser } from "@/lib/require-verified-user"
import { fetchAuthQuery } from "@/lib/auth-server"
import { api } from "../../../../convex/_generated/api"
import { BillingOverview } from "@/components/dashboard/billing/overview"

export default async function Page() {
  await requireVerifiedUser()
  const workspace = await fetchAuthQuery(api.workspace.queries.current, {})
  const owner = workspace.active?.member.role === "owner"
  const billing = owner ? await fetchAuthQuery(api.billing.getMine, {}) : null
  return <BillingOverview initial={billing} />
}
