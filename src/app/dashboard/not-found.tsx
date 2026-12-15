import Link from "next/link"
import { EmptyState, PageBody } from "@/components/dashboard/kit/presentation"
import { Button } from "@/components/ui/button"

export default function DashboardNotFound() {
  return <PageBody><EmptyState title="Page unavailable" body="This dashboard page may have moved or been removed."
    actions={<Button size="md" variant="outline" nativeButton={false} render={<Link href="/dashboard" />}>Dashboard home</Button>} /></PageBody>
}
