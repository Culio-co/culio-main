import { cn } from "@/lib/utils"
import type { ReactNode } from "react"

export function HomeSection({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0 border-sidebar-border bg-sidebar px-4 py-4 last:pb-[var(--home-bottom-padding,1rem)] even:bg-sidebar/80 not-last:border-b md:px-6", className)}>
      {children}
    </div>
  )
}
