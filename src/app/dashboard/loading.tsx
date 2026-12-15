import { Spinner } from "@/components/ui/spinner"

export default function LoadingDashboard() {
  return (
    <div className="grid min-h-full w-full place-items-center bg-sidebar p-8">
      <Spinner aria-label="Loading dashboard…" className="size-6 text-muted-foreground" />
    </div>
  )
}
