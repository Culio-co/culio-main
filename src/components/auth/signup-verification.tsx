"use client"

import { useCallback, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import EmailVerificationCard from "./email-verification-card"

const subscribe = () => () => { }
const serverSnapshot = () => null

export default function SignupVerification({ email, next, version, children }: {
    email: string
    next?: string
    version: string
    children: ReactNode
}) {
    const storageKey = `culio:signup-terms:${version}:${email}`
    const saved = useSyncExternalStore(subscribe, () => {
        try {
            return sessionStorage.getItem(storageKey) === "accepted"
        } catch {
            return false
        }
    }, serverSnapshot)
    const [accepted, setAccepted] = useState(false)
    const [reachedEnd, setReachedEnd] = useState(false)
    const [shaking, setShaking] = useState(false)
    const [checked, setChecked] = useState(false)
    const locked = !accepted && !saved
    const scrollRef = useRef<HTMLDivElement>(null)
    const otpRef = useRef<HTMLInputElement>(null)

    const observeTerms = useCallback((viewport: HTMLDivElement | null) => {
        scrollRef.current = viewport
        if (!viewport) return

        function measure() {
            if (!viewport || !viewport.clientHeight) return
            if (viewport.scrollHeight - viewport.scrollTop <= viewport.clientHeight + 2) {
                setReachedEnd(true)
            }
        }
        const observer = new ResizeObserver(measure)
        observer.observe(viewport)
        if (viewport.firstElementChild) observer.observe(viewport.firstElementChild)
        viewport.addEventListener("scroll", measure, { passive: true })
        measure()
        return () => {
            observer.disconnect()
            viewport.removeEventListener("scroll", measure)
            scrollRef.current = null
        }
    }, [])

    function accept() {
        if (!reachedEnd || !checked) return
        try {
            sessionStorage.setItem(storageKey, "accepted")
        } catch {
            // The form still works for this visit when browser storage is unavailable.
        }
        setAccepted(true)
    }

    return (
        <>
            <EmailVerificationCard email={email} next={next} disabled={locked} inputRef={otpRef} />
            <Dialog open={saved !== null && locked} onOpenChange={(open, details) => {
                if (open) return
                details.cancel()
                if ((details.reason === "outside-press" || details.reason === "escape-key") &&
                    !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                    setShaking(true)
                }
            }}>
                <DialogContent
                    showCloseButton={false}
                    initialFocus={scrollRef}
                    finalFocus={otpRef}
                    data-shaking={shaking || undefined}
                    onAnimationEnd={event => {
                        if (event.target === event.currentTarget) setShaking(false)
                    }}
                    className="sm:max-w-100 motion-safe:data-shaking:animate-dialog-shake"
                    bodyClassName="gap-3"
                    footer={
                        <DialogFooter>
                            <Button type="button" className="w-full" disabled={!reachedEnd || !checked} onClick={accept}>
                                Agree &amp; Continue
                            </Button>
                        </DialogFooter>
                    }
                >
                    <DialogHeader>
                        <DialogTitle>Terms &amp; Conditions</DialogTitle>
                        <DialogDescription>Scroll to the end to accept the terms.</DialogDescription>
                    </DialogHeader>
                    <ScrollArea
                        overflowEdgeThreshold={2}
                        className="h-[min(48dvh,24rem)] min-h-0 overflow-hidden rounded-xl border bg-background
                                   after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-16
                                   after:bg-linear-to-t after:from-background after:from-20% after:to-transparent
                                   after:opacity-0 after:transition-opacity after:duration-200 data-overflow-y-end:after:opacity-100
                                   motion-reduce:after:transition-none **:data-[slot=scroll-area-scrollbar]:z-10
                                   **:data-[slot=scroll-area-thumb]:rounded-full **:data-[slot=scroll-area-thumb]:bg-muted-foreground/30"
                        viewportProps={{
                            ref: observeTerms,
                            role: "region",
                            "aria-label": "Terms and conditions",
                            tabIndex: 0,
                            className: "overscroll-contain",
                        }}
                    >
                        <div className="p-4 pe-6 text-sm leading-relaxed">{children}</div>
                    </ScrollArea>
                    <label className="flex items-center gap-2 text-sm has-disabled:text-muted-foreground">
                        <Checkbox disabled={!reachedEnd} checked={checked} onCheckedChange={setChecked}
                            className="rounded-sm focus-visible:ring-2 focus-visible:ring-primary/50" />
                        I accept the terms and conditions
                    </label>
                </DialogContent>
            </Dialog>
        </>
    )
}
