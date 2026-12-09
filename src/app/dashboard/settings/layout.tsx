import { SettingsNavigation } from "@/components/dashboard/settings/navigation"

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <div className="grid min-h-full min-w-0 grid-cols-[minmax(0,1fr)] content-start bg-sidebar md:grid-cols-[13.5rem_minmax(0,1fr)] md:content-stretch">
    <SettingsNavigation />
    <div className="min-w-0">{children}</div>
  </div>
}
