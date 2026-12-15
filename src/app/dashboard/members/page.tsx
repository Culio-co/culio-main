import type { Metadata } from "next"
import { TeamSettings } from "@/components/dashboard/settings/team"

export const metadata: Metadata = { title: "Members · Culio" }

export default function Page() {
  return <TeamSettings />
}
