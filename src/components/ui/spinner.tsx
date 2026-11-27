import { cn } from "@/lib/utils"

function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      data-slot="spinner"
      role="status"
      aria-label="Loading"
      className={cn(
        "size-4 animate-spin animation-duration-[0.8s] motion-reduce:animation-duration-[2s]",
        className
      )}
      {...props}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3.5" strokeOpacity="0.3" />
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="3.5"
        pathLength={100}
        strokeDasharray="72 100"
        strokeLinecap="round"
        transform="rotate(-90 12 12)"
      />
    </svg>
  )
}

export { Spinner }
