"use client"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useId } from "react"

export function CardTitleHelp({ children, description }: { children: string; description: string }) {
  const tooltipId = useId()

  return (
    <Tooltip>
      <TooltipTrigger
        render={(props, { open }) => <span {...props} tabIndex={0} aria-describedby={open ? tooltipId : undefined} />}
        className="cursor-help rounded-sm underline decoration-dashed decoration-1 decoration-muted-foreground/70 underline-offset-[0.3em] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      >
        {children}
      </TooltipTrigger>
      <TooltipContent id={tooltipId} role="tooltip" className="max-w-64 rounded-lg text-sm leading-snug motion-reduce:animate-none" sideOffset={8}>
        {description}
      </TooltipContent>
    </Tooltip>
  )
}
