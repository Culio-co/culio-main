"use client"

import { usePathname } from "next/navigation"
import { PageBody } from "@/components/dashboard/kit/presentation"
import { DashboardProblem } from "@/components/dashboard/kit/states"
import { isActive, navigation } from "@/lib/dashboard/nav"

export default function DashboardError({ error, reset }: { error: Error; reset: () => void }) {
  const path = usePathname()
  const parent = navigation.find(item => item.href !== path && isActive(path, item.href))
  const back = parent ? { href: parent.href, label: "Back to " + parent.label } : { href: "/dashboard", label: "Dashboard home" }
  return <PageBody><DashboardProblem error={error} retry={reset} back={back} /></PageBody>
}
