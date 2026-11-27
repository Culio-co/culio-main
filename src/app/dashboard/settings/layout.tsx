import { SettingsNavigation } from "@/components/dashboard/settings/navigation"

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-5 p-4 md:grid-cols-[10rem_minmax(0,1fr)] md:p-6">
    <SettingsNavigation />
    <div className="min-w-0">{children}</div>
  </div>
}
