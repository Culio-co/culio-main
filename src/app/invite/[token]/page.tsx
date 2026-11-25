import { Placeholder } from "@/components/dashboard/shell/placeholder"
import { requireVerifiedUser } from "@/lib/require-verified-user"
export default async function Page() {
  await requireVerifiedUser()
  return <Placeholder title="Team invitations" />
}
