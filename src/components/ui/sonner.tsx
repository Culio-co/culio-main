"use client"

import { Toaster as Sonner, type ToasterProps } from "sonner"
import {
  IconAlertOctagon,
  IconAlertTriangle,
  IconCircleCheck,
  IconInfoCircle,
  IconX,
} from "@tabler/icons-react"

import { buttonVariants } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"

/**
 * Sonner runs unstyled: it keeps the stacking, swiping and timers, and every visible part is
 * styled here. A toast's bottom edge carries a line that shrinks over its lifetime and pauses
 * while the stack is hovered, as sonner's timer does. It runs for `--toast-duration` (4s, sonner's
 * default); a toast with another `duration` sets the variable in its `className`, and `0s` hides
 * the line for a toast that stays up.
 */
const toastClassName = cn(
  "flex w-(--width) items-start gap-3 rounded-2xl border border-border bg-popover p-4 pr-3.5",
  "font-sans text-sm text-popover-foreground shadow-lg shadow-black/5 dark:shadow-black/30",
  // Toasts stacked behind the front one show only their edge.
  "data-[front=false]:data-[expanded=false]:*:opacity-0",
  // Countdown line, inset from the rounded corners.
  "[--toast-line:color-mix(in_oklab,var(--foreground)_22%,transparent)]",
  "bg-[image:linear-gradient(var(--toast-line),var(--toast-line))] bg-no-repeat",
  "[background-position:1rem_100%] [background-size:0_3px] animate-toast-countdown",
  "data-[expanded=true]:[animation-play-state:paused]",
  "data-[type=loading]:animate-none data-[front=false]:data-[expanded=false]:[--toast-line:transparent]"
)

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      // Colors come from the app's tokens, which follow `.dark`. Sonner's own dark theme would
      // still recolor descriptions (it is not limited to styled toasts), and with no theme
      // provider in the app "system" followed the OS, not the page.
      theme="light"
      position="bottom-center"
      className="toaster"
      closeButton
      icons={{
        success: <IconCircleCheck className="size-4.5 text-success" stroke={1.75} />,
        info: <IconInfoCircle className="size-4.5 text-muted-foreground" stroke={1.75} />,
        warning: <IconAlertTriangle className="size-4.5 text-amber-500" stroke={1.75} />,
        error: <IconAlertOctagon className="size-4.5 text-destructive" stroke={1.75} />,
        loading: <Spinner aria-hidden="true" className="size-4 text-muted-foreground" />,
        close: <IconX className="size-4" stroke={1.75} />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: toastClassName,
          // Sonner centers its loader absolutely inside this box.
          icon: "relative flex h-5 w-4.5 shrink-0 items-center justify-center",
          content: "flex min-w-0 flex-1 flex-col gap-0.5",
          title: "leading-5 font-medium text-foreground",
          // `!`: sonner's own CSS is unlayered, so its description color would otherwise win.
          description: "leading-5 text-muted-foreground!",
          actionButton: cn(buttonVariants({ variant: "outline", size: "sm" }), "ml-1 self-center"),
          cancelButton: cn(buttonVariants({ variant: "ghost", size: "sm" }), "ml-1 self-center"),
          // Sonner renders it first; `order-last` puts it at the right end of the row, after any action.
          closeButton: cn(
            buttonVariants({ variant: "ghost", size: "icon-sm" }),
            "order-last -mr-1 self-center text-muted-foreground"
          ),
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
