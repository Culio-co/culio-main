"use client";

import { MarketingDither } from "@/components/common/marketing-dither";
import { cn } from "@/lib/utils";
import { IconArrowUpRight, IconMessageCircleFilled } from "@tabler/icons-react";
import Image from "next/image";
import type { ReactNode } from "react";

/*
 * Testimonials, ported from Quotient's community reviews: a header band, then two
 * rows of review cards that drift past in opposite directions and pause on hover.
 */

export interface Testimonial {
    name: string;
    business: string;
    avatar?: string;
    quote: string;
}

// Sample copy and stock portraits for the layout. Replace with approved customer testimonials.
export const TESTIMONIALS: Testimonial[] = [
    {
        name: "Eli Brooks",
        business: "Owner, Glow Studio",
        avatar: "/assets/testimonials/headshot-1.jpg",
        quote: "Clients message us at midnight and Culio has them booked before I've even woken up.",
    },
    {
        name: "Sam Rivera",
        business: "Manager, Osu Grill House",
        avatar: "/assets/testimonials/headshot-2.jpg",
        quote: "Weekday tables used to sit empty. One rainy-day promo filled them in an afternoon.",
    },
    {
        name: "Alex Chen",
        business: "Agent, Prime Homes",
        avatar: "/assets/testimonials/headshot-3.jpg",
        quote: "Every viewing request gets an answer in seconds, so we stopped losing leads to slower agents.",
    },
    {
        name: "Theo Park",
        business: "Owner, Kwik Motors",
        avatar: "/assets/testimonials/headshot-4.jpg",
        quote: "Customers get a WhatsApp when their car is ready. The phone barely rings anymore.",
    },
    {
        name: "Jules Ellis",
        business: "Front desk, Smile Dental",
        avatar: "/assets/testimonials/headshot-5.jpg",
        quote: "Reminders cut our no-shows, and the team shares one inbox instead of three phones.",
    },
    {
        name: "Robin Hall",
        business: "Founder, FitHaus Gym",
        avatar: "/assets/testimonials/headshot-6.jpg",
        quote: "The winback campaign brought back members we hadn't seen in months.",
    },
];

const FRAME = "mx-auto w-full max-w-[calc(100%-2rem)] border-x border-dashed border-border md:max-w-[calc(100%-8rem)] xl:max-w-240 2xl:max-w-292 3xl:max-w-312";

function ReviewCard({ review }: { review: Testimonial }) {
    return (
        <li className="flex w-80 max-w-[85vw] shrink-0 grow snap-start border-r border-dashed border-border sm:w-90">
            <figure className="group/card flex w-full flex-col bg-background transition-colors duration-200 hover:bg-muted/60">
                <figcaption className="relative flex min-h-20 items-center gap-4 border-b border-dashed border-border px-6 py-4 md:min-h-22 md:px-8">
                    <span
                        aria-hidden="true"
                        className="absolute top-1/2 left-0 h-6 w-0.5 -translate-y-1/2 scale-y-0 bg-primary transition-transform duration-200 group-hover/card:scale-y-100"
                    />
                    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-sm font-medium text-muted-foreground ring-1 ring-border ring-inset">
                        {review.avatar ? (
                            <Image src={review.avatar} width={40} height={40} alt="" className="size-full object-cover" />
                        ) : (
                            <span aria-hidden="true">{review.name.slice(0, 1)}</span>
                        )}
                    </span>
                    <div>
                        <p className="text-sm font-medium text-foreground">{review.name}</p>
                        <p className="text-sm text-muted-foreground">{review.business}</p>
                    </div>
                    <IconArrowUpRight
                        aria-hidden="true"
                        className="ml-auto size-5 shrink-0 -translate-x-1 translate-y-1 text-primary opacity-0 transition duration-200 group-hover/card:translate-0 group-hover/card:opacity-100"
                    />
                </figcaption>
                <blockquote className="min-h-32 px-6 py-6 text-base text-foreground md:min-h-36 md:px-8">“{review.quote}”</blockquote>
            </figure>
        </li>
    );
}

/** A full-width band with a dashed rule under it, holding the framed content. `split` runs the author/quote rule out to the page edges too. */
function Band({ children, split = false }: { children: ReactNode; split?: boolean }) {
    return (
        <div
            className={cn(
                "relative border-b border-dashed border-border",
                split && "before:pointer-events-none before:absolute before:inset-x-0 before:top-20 before:-translate-y-full before:border-t before:border-dashed before:border-border md:before:top-22",
            )}
        >
            <div className={FRAME}>{children}</div>
        </div>
    );
}

function ReviewRow({ reviews, reverse = false }: { reviews: Testimonial[]; reverse?: boolean }) {
    const moves = reviews.length > 2;
    return (
        <div
            role="region"
            aria-label={reverse ? "More customer reviews" : "Customer reviews"}
            tabIndex={0}
            className="group/row flex snap-x snap-mandatory overflow-x-auto -outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary motion-safe:snap-none motion-safe:overflow-clip motion-safe:focus-visible:overflow-x-auto"
        >
            {/* Two copies of the row side by side: each slides one copy's width, so the loop is seamless. */}
            {(moves ? [0, 1] : [0]).map((copy) => (
                <ul
                    key={copy}
                    aria-hidden={copy === 1 || undefined}
                    inert={copy === 1}
                    className={cn(
                        "flex w-max min-w-full shrink-0",
                        // Direction and delay live in the shorthand: separate longhand utilities lose to it in the cascade.
                        moves &&
                            (reverse
                                ? "motion-safe:animate-[marquee_57s_linear_-48s_infinite_reverse]"
                                : "motion-safe:animate-[marquee_57s_linear_-11s_infinite]"),
                        moves && "group-hover/row:paused group-focus-visible/row:animate-none",
                        copy === 1 && "hidden group-focus-visible/row:hidden motion-safe:flex",
                    )}
                >
                    {reviews.map((review) => (
                        <ReviewCard key={review.name} review={review} />
                    ))}
                </ul>
            ))}
        </div>
    );
}

export function Testimonials({ reviews = TESTIMONIALS }: { reviews?: Testimonial[] }) {
    const split = reviews.length > 3 ? Math.ceil(reviews.length / 2) : reviews.length;
    const rows = [reviews.slice(0, split), reviews.slice(split)].filter((row) => row.length > 0);

    return (
        <section id="testimonials" aria-labelledby="testimonials-heading" className="w-full border-t border-dashed border-border bg-background text-foreground">
            <Band>
                <header className="relative isolate grid gap-7 overflow-hidden px-6 pt-14 pb-20 sm:px-10 md:min-h-94 md:grid-cols-[45%_1fr] md:items-start md:gap-0 md:px-0 md:pt-24 md:pb-28">
                    {/* Phones keep a plain header: the dither would sit right behind the text there. */}
                    <MarketingDither className="-z-10 opacity-15 max-md:hidden" />
                    <p className="relative flex w-fit items-center gap-2.5 self-start border-b border-dashed border-border px-2 pb-3 text-sm font-medium md:ml-8 md:justify-self-center md:pt-3">
                        <span aria-hidden="true" className="text-xs text-muted-foreground">{"//"}</span>
                        <IconMessageCircleFilled aria-hidden="true" className="size-5 shrink-0 text-primary" />
                        Customers
                        <span aria-hidden="true" className="text-xs text-muted-foreground">{"\\\\"}</span>
                    </p>
                    <div className="relative md:pr-8">
                        <h2 id="testimonials-heading" className="text-3xl font-medium tracking-tighter text-balance text-foreground sm:text-4xl lg:text-5xl">
                            Why businesses
                            <br />
                            stick with <span className="whitespace-nowrap text-primary">Culio</span>
                        </h2>
                        <p className="mt-4 text-base text-muted-foreground">Owners and front desks on what changed once Culio started answering.</p>
                    </div>
                </header>
            </Band>
            {rows.map((row, index) => (
                <Band key={index} split>
                    <ReviewRow reviews={row} reverse={index === 1} />
                </Band>
            ))}
        </section>
    );
}
