import { SettingsNavigation } from "@/components/dashboard/settings/navigation"

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <div className="grid min-h-full min-w-0 content-start bg-sidebar md:content-stretch">
    <SettingsNavigation />
    <div className="min-w-0">{children}</div>
  </div>
}
