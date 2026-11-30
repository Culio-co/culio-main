"use client"

import { ConsentManagerDialog, CookieBanner } from "@c15t/nextjs/client"

import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const secondaryButton = {
  noStyle: true,
  className: buttonVariants({ variant: "secondary", className: "h-9 flex-1 px-3 sm:flex-none sm:px-4" }),
}

const primaryButton = {
  noStyle: true,
  className: buttonVariants({ className: "flex-1 px-3 sm:flex-none sm:px-4" }),
}

export function ConsentControls() {
  return (
    <>
      <CookieBanner
        description="This site uses tracking technologies. You may opt in or opt out of the use of these technologies."
        rejectButtonText="Reject"
        // Phones fit all three buttons on one row, so "Accept All" shortens to "Accept" there.
        acceptButtonText={
          <>
            Accept<span className="max-sm:hidden"> All</span>
          </>
        }
        trapFocus={false}
        theme={{
          "banner.card": {
            noStyle: true,
            className: cn(
              "relative w-full max-w-[23rem] overflow-hidden rounded-2xl",
              "border border-solid border-border bg-popover text-popover-foreground shadow-lg"
            ),
          },
          "banner.header.root": {
            noStyle: true,
            className: "flex flex-col gap-1.5 px-4 pt-4 pb-1",
          },
          "banner.header.title": {
            noStyle: true,
            className: "text-base leading-none font-medium text-foreground",
          },
          "banner.header.description": {
            noStyle: true,
            className: "text-sm leading-5 text-muted-foreground",
          },
          "banner.footer": {
            noStyle: true,
            className: "flex justify-between gap-2 px-4 py-2.5",
          },
          "banner.footer.sub-group": {
            noStyle: true,
            className: "flex flex-2 items-center gap-2 sm:flex-none",
          },
          "banner.footer.reject-button": secondaryButton,
          "banner.footer.accept-button": secondaryButton,
          "banner.footer.customize-button": primaryButton,
        }}
      />

      <ConsentManagerDialog
        theme={{
          "dialog.root": {
            className: cn(
              "[--dialog-height:100%] [--dialog-font-family:var(--font-sans)]",
              "[--dialog-background-color:var(--background)] [--dialog-background-color-dark:var(--background)]",
              "[--dialog-card-radius:var(--radius-2xl)]"
            ),
          },
          "dialog.overlay": {
            className: "[--dialog-overlay-background-color:rgb(0_0_0/20%)] [--dialog-overlay-background-color-dark:rgb(0_0_0/40%)]",
          },
          "dialog.title": {
            noStyle: true,
            className:
              "text-base leading-none font-medium tracking-tight text-foreground",
          },
          "dialog.description": {
            noStyle: true,
            className: "text-sm text-muted-foreground",
          },
          "dialog.header": {
            className: "[--dialog-header-gap:0.5rem] [--dialog-card-gap:0]",
          },
          "dialog.footer": {
            className: cn(
              "border-dashed [--dialog-border-width:1px]",
              "[--dialog-stroke-color:var(--edge)] [--dialog-stroke-color-dark:var(--edge)]",
              "[--dialog-branding-icon-height:1.125rem] [--dialog-branding-font-size:0.875rem]",
              "[--dialog-branding-focus-color:color-mix(in_oklab,var(--ring)_50%,transparent)]",
              "[--dialog-branding-focus-color-dark:var(--dialog-branding-focus-color)]",
              "[--dialog-foreground-color:var(--muted-foreground)] [--dialog-foreground-color-dark:var(--muted-foreground)]"
            ),
          },
          "widget.accordion.item": {
            noStyle: true,
            className: "rounded-xl border border-dashed border-edge",
          },
          "widget.accordion.trigger": {
            noStyle: true,
            className: "flex items-center gap-3 pr-3",
          },
          "widget.accordion.trigger-inner": {
            noStyle: true,
            className: cn(
              "flex flex-1 items-center rounded-xl px-4 py-3 text-sm font-normal text-foreground **:[svg]:hidden",
              "outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
            ),
          },
          "widget.accordion.content": {
            noStyle: true,
            className:
              "overflow-hidden px-4 data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down",
          },
          "widget.accordion.content-inner": {
            noStyle: true,
            className: "pb-4 text-sm text-muted-foreground",
          },
          "widget.switch": {
            noStyle: true,
            className: cn(
              "inline-flex h-4.5 w-8 shrink-0 items-center rounded-full transition-all",
              "border border-transparent",
              "outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
              "disabled:cursor-not-allowed disabled:opacity-50",
              "data-[state=checked]:bg-primary data-[state=unchecked]:bg-input dark:data-[state=unchecked]:bg-input/80"
            ),
          },
          "widget.switch.track": {
            noStyle: true,
          },
          "widget.switch.thumb": {
            noStyle: true,
            className: cn(
              "pointer-events-none block size-4 rounded-full bg-background ring-0 transition-[translate,background-color]",
              "data-[state=checked]:translate-x-[calc(100%-2px)] data-[state=unchecked]:translate-x-0 dark:data-[state=checked]:bg-primary-foreground dark:data-[state=unchecked]:bg-foreground"
            ),
          },
          "widget.footer.sub-group": {
            noStyle: true,
            className: "grid grid-cols-2 gap-2 sm:flex",
          },
          "widget.footer.reject-button": secondaryButton,
          "widget.footer.accept-button": secondaryButton,
          "widget.footer.save-button": primaryButton,
        }}
      />
    </>
  )
}
