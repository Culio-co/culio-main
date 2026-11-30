"use client";

import { openCulioSetupBookingWhenVisible } from "@/components/common/cal-trigger";
import { SwellBadge } from "@/components/common/swell-badge";
import { Button } from "@/components/ui/button";
import { appHref } from "@/lib/site-urls";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useState } from "react";
import { HeroIllustration, type HeroGoal } from "./hero-illustration";

// What the illustration's read-out says the customer did.
const GOAL: HeroGoal = "Winback";

const SAMPLE_BUSINESS = "Glow Studio";

const STAR_PATH = "M12 0C12 9 9 12 0 12C9 12 12 15 12 24C12 15 15 12 24 12C15 12 12 9 12 0Z";
const signUpHref = appHref("/sign-up");

function GridIntersection({ className }: { className: string }) {
    return (
        <span
            className={cn(
                "absolute bottom-0 grid size-12 -translate-x-1/2 translate-y-1/2 place-items-center rounded-full border border-border/70 max-sm:size-9",
                className,
            )}
        >
            <svg viewBox="0 0 24 24" fill="currentColor" className="relative size-6 text-primary max-sm:size-5">
                <path d={STAR_PATH} />
            </svg>
        </span>
    );
}

export function Hero() {
    const [bookingDemo, setBookingDemo] = useState(false);
    const [bookingError, setBookingError] = useState(false);

    async function bookDemo() {
        if (bookingDemo) return;
        setBookingError(false);
        setBookingDemo(true);
        try {
            await openCulioSetupBookingWhenVisible();
        } catch {
            setBookingError(true);
        } finally {
            setBookingDemo(false);
        }
    }

    return (
        <section aria-labelledby="hero-heading" className="overflow-clip">
            <div className="relative isolate mx-auto w-full max-w-[calc(100%-2rem)] border-x border-dashed border-border md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312">
                {/* Background grid: dashed cell lines that fade out towards the bottom. */}
                <div
                    aria-hidden="true"
                    className={cn(
                        "absolute inset-x-0 top-0 -z-20 grid grid-cols-11 mask-b-from-75% max-sm:max-h-150 max-sm:grid-cols-5 max-sm:overflow-clip",
                        // The frame's dashed edge already closes the last column.
                        "[&>*:nth-child(11n)]:border-r-0 max-sm:[&>*:nth-child(11n)]:border-r max-sm:[&>*:nth-child(5n)]:border-r-0",
                    )}
                >
                    {Array.from({ length: 55 }, (_, index) => (
                        <span key={index} className="aspect-square border-r border-b border-dashed border-border" />
                    ))}
                </div>

                {/* First grid row, holding the two markers on its bottom corners. */}
                <div aria-hidden="true" className="pointer-events-none relative z-10 aspect-11/1 w-full max-sm:aspect-5/1">
                    <GridIntersection className="left-2/11 max-lg:left-1/11 max-sm:left-1/5" />
                    <GridIntersection className="left-9/11 max-lg:left-10/11 max-sm:left-4/5" />
                </div>

                {/* Copy */}
                <div
                    className={cn(
                        "relative mx-auto mt-14 w-7/11 text-center",
                        // Blank out the grid behind the copy, stopping 1px short on the right so the
                        // column lines on both edges stay visible.
                        "before:absolute before:right-px before:left-0 before:-top-14 before:-bottom-36 before:-z-10 before:bg-background",
                        "max-lg:w-9/11",
                        "max-sm:mx-4 max-sm:mt-8 max-sm:w-auto max-sm:before:inset-x-0",
                        "max-sm:before:-top-4 max-sm:before:-bottom-24",
                    )}
                >
                    {/* Mobile: carry the gutter lines from the top strip down through the copy. */}
                    <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-10 -bottom-24 left-[calc(20%-0.6rem)] -z-5 hidden border-l border-dashed border-border mask-b-from-30% max-sm:block"
                    />
                    <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-10 -bottom-24 left-[calc(80%+0.6rem)] -z-5 hidden border-l border-dashed border-border mask-b-from-30% max-sm:block"
                    />
                    <SwellBadge href="/pricing">WhatsApp and SMS, one inbox</SwellBadge>
                    <h1
                        id="hero-heading"
                        className="-mx-10 mt-4 md:mt-6 text-4xl font-medium tracking-tighter text-balance sm:text-5xl lg:text-6xl max-sm:-mx-2"
                    >
                        Turn every enquiry
                        <br />
                        <span className="text-primary">into a booked customer</span>
                    </h1>
                    <p className="mx-auto mt-4 text-lg tracking-tight text-foreground/80 max-sm:mt-5 max-sm:max-w-sm max-sm:px-1.5 max-sm:text-base">
                        Answer enquiries, follow up leads, and bring quiet customers back.{" "}
                        <br className="max-sm:hidden" />
                        Every message runs over WhatsApp and SMS from{" "}
                        <span className="rounded bg-secondary px-1 py-0.5">one shared inbox.</span>
                    </p>
                    <div className="mt-7 flex flex-wrap justify-center gap-3 max-sm:mt-6 max-sm:flex-col max-sm:gap-2.5 max-sm:px-7">
                        <Button nativeButton={false} render={<Link href={signUpHref} />} className="max-sm:w-full h-9.75">
                            Start for free
                        </Button>
                        <Button type="button" variant="secondary" aria-haspopup="dialog" loading={bookingDemo} onClick={bookDemo} className="max-sm:w-full">
                            Book Demo
                        </Button>
                    </div>
                    {bookingError && (
                        <p role="status" className="mt-3 text-sm text-destructive">
                            Couldn’t open the booking calendar. Please try again.
                        </p>
                    )}
                </div>

                {/* Illustration slot */}
                <div className="relative mx-auto mt-12 aspect-744/575 w-full max-w-240 px-2 max-sm:mt-6 max-sm:px-0">
                    <HeroIllustration goal={GOAL} business={SAMPLE_BUSINESS} />
                    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-linear-to-b from-transparent to-background" />
                </div>
            </div>
        </section>
    );
}
