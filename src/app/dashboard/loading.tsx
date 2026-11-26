import { PageBody } from "@/components/dashboard/kit/presentation"
import { ListSkeleton } from "@/components/dashboard/kit/states"

export default function LoadingDashboard() {
  return <PageBody><ListSkeleton label="Loading dashboard…" /></PageBody>
}
