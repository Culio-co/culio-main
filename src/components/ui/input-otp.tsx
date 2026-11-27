"use client"

import * as React from "react"
import { OTPInput, OTPInputContext } from "input-otp"

import { cn } from "@/lib/utils"

/** A single input for typing, paste, and autofill, with a visible box for each character. */
function InputOTP({
  className,
  containerClassName,
  ...props
}: React.ComponentProps<typeof OTPInput> & {
  containerClassName?: string
}) {
  return (
    <OTPInput
      data-slot="input-otp"
      containerClassName={cn(
        "group/otp flex w-full items-center gap-2 has-disabled:opacity-50",
        containerClassName
      )}
      spellCheck={false}
      className={cn("disabled:cursor-not-allowed", className)}
      {...props}
    />
  )
}

function InputOTPGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="input-otp-group"
      className={cn("flex min-w-0 flex-1 items-center gap-2", className)}
      {...props}
    />
  )
}

function InputOTPSlot({
  index,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  index: number
}) {
  const inputOTPContext = React.useContext(OTPInputContext)
  const { char, hasFakeCaret, isActive } = inputOTPContext?.slots[index] ?? {}

  return (
    <div
      data-slot="input-otp-slot"
      data-active={isActive}
      data-filled={char ? true : undefined}
      className={cn(
        "pointer-events-none relative flex h-11 min-w-0 flex-1 items-center justify-center rounded-xl border border-input bg-input/20 text-lg font-medium tabular-nums shadow-xs transition-[background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none dark:bg-input/30",
        "data-filled:bg-background dark:data-filled:bg-input/40",
        "data-[active=true]:z-10 data-[active=true]:border-primary data-[active=true]:bg-background data-[active=true]:ring-3 data-[active=true]:ring-primary/50",
        "group-has-aria-invalid/otp:border-destructive group-has-aria-invalid/otp:data-[active=true]:border-destructive group-has-aria-invalid/otp:data-[active=true]:ring-destructive/20 dark:group-has-aria-invalid/otp:border-destructive/50",
        className
      )}
      {...props}
    >
      {char && (
        <span
          key={char}
          className="motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-75 motion-safe:slide-in-from-bottom-2 motion-safe:duration-200 motion-safe:ease-out"
        >
          {char}
        </span>
      )}
      {hasFakeCaret && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-5 w-0.5 rounded-full bg-foreground motion-safe:animate-caret-blink" />
        </div>
      )}
    </div>
  )
}

function InputOTPSeparator({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="input-otp-separator"
      role="separator"
      className={cn("h-0.5 w-2 shrink-0 rounded-full bg-border", className)}
      {...props}
    />
  )
}

export { InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator }
