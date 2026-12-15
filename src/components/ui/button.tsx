"use client"

import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"
import { Spinner } from "@/components/ui/spinner"

const primaryButtonSurface = [
  "[--button-border:color-mix(in_oklab,var(--primary)_88%,black)] [--button-shadow:color-mix(in_oklab,var(--primary)_68%,black)]",
  "border-(color:--button-border)/70 bg-linear-to-b bg-clip-border",
  "from-[color-mix(in_oklab,var(--primary)_84%,white)] to-primary text-primary-foreground",
  "shadow-[inset_0_1px_0_rgb(255_255_255/35%),0_1px_2px_color-mix(in_oklab,var(--button-shadow)_22%,transparent),0_4px_10px_color-mix(in_oklab,var(--primary)_18%,transparent)]",
]

const buttonStyles = cva(
  [
    "group/button inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl font-medium font-sans!",
    "border border-transparent bg-clip-padding text-sm whitespace-nowrap",
    "transition-all outline-none select-none focus-visible:border-ring",
    "disabled:pointer-events-none disabled:opacity-50",
    "aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive/20",
    "dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        default: [
          ...primaryButtonSurface,
          "normal-case",
          "active:shadow-[inset_0_1px_0_rgb(255_255_255/25%),0_1px_2px_color-mix(in_oklab,var(--button-shadow)_18%,transparent)]",
          "transition-[filter,translate,box-shadow] hover:brightness-105 focus-visible:border-(color:--button-border)/70",
          "motion-safe:active:translate-y-px motion-reduce:transition-none",
        ],
        outline:
          "border-edge bg-background hover:bg-secondary hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        secondary:
          "font-sans bg-secondary text-secondary-foreground/70 hover:text-secondary-foreground hover:bg-secondary/80 aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 dark:bg-destructive/20 dark:hover:bg-destructive/30",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-10 gap-1.5 px-4 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 gap-1 px-2 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 px-2.5 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        md: "h-9 gap-1.5 px-4 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        lg: "h-10.5 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        icon: "size-8",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7",
        "icon-md": "size-9",
        "icon-lg": "size-10",
      },
    },
    compoundVariants: [
      { variant: "default", size: "default", className: "gap-3" },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function buttonVariants(props?: Parameters<typeof buttonStyles>[0]) {
  return cn(buttonStyles(props))
}

function Button({
  className,
  variant = "default",
  size = "default",
  loading = false,
  loadingText,
  disabled,
  "aria-busy": ariaBusy,
  children,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants> & {
  loading?: boolean
  /** Replaces the label while loading, led by a spinner. Without it the spinner covers the label instead. */
  loadingText?: React.ReactNode
}) {
  const labelled = loading && loadingText != null
  return (
    <ButtonPrimitive
      data-slot="button"
      className={buttonVariants({ variant, size, className: [className, "relative"] })}
      disabled={loading || disabled}
      aria-busy={loading || ariaBusy}
      {...props}
    >
      <span className={cn("inline-flex items-center gap-1.5", loading && !labelled && "opacity-0")}>
        {labelled ? <><Spinner aria-hidden="true" />{loadingText}</> : children}
      </span>
      {loading && !labelled && (
        <span className="pointer-events-none absolute inset-0 grid place-items-center">
          <Spinner aria-hidden="true" />
        </span>
      )}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants, primaryButtonSurface }
